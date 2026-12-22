/*
  GT-324: the Chatsuki Agent API core.

  One key per client business lets that business's own AI agent work
  with its Chatsuki data (spec: chatsuki-agent-api-spec.md). This
  module is the whole surface: Bearer key auth, the four data reads
  and one write, and the MCP JSON-RPC handler that wraps the same
  functions as five tools. api/agent/[...slug].ts is the thin Vercel
  function that serves it, so the API costs one function.

  Auth contract:
  - The raw key is never stored and never sent anywhere. The client
    presents it as "Authorization: Bearer <key>"; the server hashes
    it with SHA-256 and looks the hash up in agent_api_keys
    (database/021) with the service role. A missing, unknown, or
    revoked key is the same 401, and every failure path fails CLOSED:
    if Supabase is not configured or the keys table is not there yet
    (021 unapplied), nothing authenticates.
  - Every data query is filtered by the authenticated key's
    business_id. The business never comes from the request: a booking
    body that names a different business_id is rejected, and one that
    names the key's own business is accepted and ignored.

  Throttle: a per-key sliding window in memory (60 requests per
  minute), the desk and chat pattern with pruneThrottleHits. The
  durable helper in chat.ts is not reused: its fixed max of 10 per
  minute is tuned for chat traffic and would strangle agent polling.

  Audit: every authenticated call writes one agent_api_audit row and
  stamps the key's last_used_at, both best-effort with the service
  role. A failed audit write never fails the request.

  Availability honesty: Chatsuki has no slot engine. The desk treats
  a booking as a request the business confirms, so availability here
  is the business's real opening_hours and timezone plus its upcoming
  booked times from the bookings table. No slot grid is invented.
*/

import { createHash, timingSafeEqual } from 'node:crypto';
import {
  fetchWithTimeout,
  pruneThrottleHits,
  RATE_LIMIT_TIMEOUT_MS,
  SHEET_TIMEOUT_MS,
  type FetchLike,
} from './chat.js';
import {
  isBodyTooLarge,
  isPlainRecord,
  validatePartySize,
} from './_validateCore.js';
import { parsePreferredSchedule } from './desk.js';

declare const process: { env: Record<string, string | undefined> };

export interface AgentRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
}

export interface AgentResponse {
  status: (code: number) => AgentResponse;
  json: (body: unknown) => void;
}

export interface AgentKeyContext {
  keyId: string;
  businessId: string;
  label: string | null;
}

export interface AgentEnv {
  SUPABASE_URL?: string | undefined;
  VITE_SUPABASE_URL?: string | undefined;
  SUPABASE_SERVICE_ROLE_KEY?: string | undefined;
  [key: string]: string | undefined;
}

const THROTTLE_WINDOW_MS = 60_000;
const THROTTLE_MAX_PER_KEY = 60;
const PRUNE_THRESHOLD = 256;
const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;
const BOOKED_TIMES_LIMIT = 200;

const keyHits = new Map<string, number[]>();

export function agentThrottleEntryCountForTest(): number {
  return keyHits.size;
}

export function pruneAgentThrottleForTest(now: number): void {
  pruneThrottleHits(keyHits, now);
}

function isKeyThrottled(keyId: string, now: number): boolean {
  if (keyHits.size > PRUNE_THRESHOLD) {
    pruneThrottleHits(keyHits, now);
  }
  const recent = (keyHits.get(keyId) ?? []).filter(
    (t) => now - t < THROTTLE_WINDOW_MS,
  );
  recent.push(now);
  keyHits.set(keyId, recent);
  return recent.length > THROTTLE_MAX_PER_KEY;
}

export function hashAgentKey(raw: string): string {
  return createHash('sha256').update(raw, 'utf8').digest('hex');
}

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  for (const key of Object.keys(headers)) {
    if (key.toLowerCase() === name) {
      const value = headers[key];
      return Array.isArray(value) ? value[0] : value;
    }
  }
  return undefined;
}

function supabaseBase(env: AgentEnv): string {
  return (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
}

function serviceHeaders(env: AgentEnv): Record<string, string> | null {
  const key = env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!supabaseBase(env) || !key) return null;
  return { apikey: key, Authorization: `Bearer ${key}` };
}

/*
  Authenticate one request. Returns the key context, or null for
  every failure: no header, a malformed header, an unknown hash, a
  revoked key, an unconfigured server, or an upstream error. The
  presented token is always hashed and (when configured) always
  looked up, so a missing key and an unknown key take the same path
  and cost the same round trip.
*/
export async function authenticateAgentKey(
  env: AgentEnv,
  fetchFn: FetchLike,
  headers: Record<string, string | string[] | undefined>,
): Promise<AgentKeyContext | null> {
  const presented = headerValue(headers, 'authorization') ?? '';
  const match = /^Bearer\s+(.+)$/i.exec(presented.trim());
  const rawKey = match ? match[1].trim() : '';
  const usable = rawKey.length >= 16 && rawKey.length <= 512;
  const hash = hashAgentKey(usable ? rawKey : 'chatsuki-agent-dummy-key');
  const base = supabaseBase(env);
  const svc = serviceHeaders(env);
  if (!base || !svc) return null;
  try {
    const res = await fetchWithTimeout(
      `${base}/rest/v1/agent_api_keys?select=id,business_id,key_hash,label,revoked_at&key_hash=eq.${hash}&limit=1`,
      { headers: svc },
      SHEET_TIMEOUT_MS,
      fetchFn,
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as
      | Array<{
          id?: unknown;
          business_id?: unknown;
          key_hash?: unknown;
          label?: unknown;
          revoked_at?: unknown;
        }>
      | null;
    const row = Array.isArray(rows) ? rows[0] : undefined;
    if (!row || typeof row.id !== 'string' || typeof row.business_id !== 'string') {
      return null;
    }
    if (typeof row.key_hash !== 'string') return null;
    const stored = Buffer.from(row.key_hash, 'utf8');
    const presentedHash = Buffer.from(hash, 'utf8');
    if (
      stored.length !== presentedHash.length ||
      !timingSafeEqual(stored, presentedHash)
    ) {
      return null;
    }
    if (row.revoked_at !== null && row.revoked_at !== undefined) return null;
    if (!usable) return null;
    return {
      keyId: row.id,
      businessId: row.business_id,
      label: typeof row.label === 'string' ? row.label : null,
    };
  } catch {
    return null;
  }
}

/* Best-effort audit row plus last_used_at stamp. Never throws. */
async function recordUsage(
  env: AgentEnv,
  fetchFn: FetchLike,
  ctx: AgentKeyContext,
  endpoint: string,
  method: string,
  status: number,
  now: number,
): Promise<void> {
  const base = supabaseBase(env);
  const svc = serviceHeaders(env);
  if (!base || !svc) return;
  const jsonHeaders = {
    ...svc,
    'Content-Type': 'application/json',
    Prefer: 'return=minimal',
  };
  try {
    await fetchWithTimeout(
      `${base}/rest/v1/agent_api_audit`,
      {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({
          key_id: ctx.keyId,
          business_id: ctx.businessId,
          endpoint,
          method,
          status,
        }),
      },
      RATE_LIMIT_TIMEOUT_MS,
      fetchFn,
    );
  } catch {
    /* best-effort: an audit failure never fails the request */
  }
  try {
    await fetchWithTimeout(
      `${base}/rest/v1/agent_api_keys?id=eq.${encodeURIComponent(ctx.keyId)}`,
      {
        method: 'PATCH',
        headers: jsonHeaders,
        body: JSON.stringify({ last_used_at: new Date(now).toISOString() }),
      },
      RATE_LIMIT_TIMEOUT_MS,
      fetchFn,
    );
  } catch {
    /* best-effort, same contract as the audit row */
  }
}

interface DataResult {
  status: number;
  body: Record<string, unknown>;
}

function upstreamUnavailable(): DataResult {
  return { status: 502, body: { error: 'upstream_unavailable' } };
}

async function restGetRows(
  env: AgentEnv,
  fetchFn: FetchLike,
  path: string,
): Promise<Array<Record<string, unknown>> | null> {
  const base = supabaseBase(env);
  const svc = serviceHeaders(env);
  if (!base || !svc) return null;
  try {
    const res = await fetchWithTimeout(
      `${base}/rest/v1/${path}`,
      { headers: svc },
      SHEET_TIMEOUT_MS,
      fetchFn,
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as unknown;
    return Array.isArray(rows) ? (rows as Array<Record<string, unknown>>) : null;
  } catch {
    return null;
  }
}

function parseLimit(raw: unknown): number | null {
  if (raw === undefined || raw === null) return DEFAULT_LIMIT;
  const value = typeof raw === 'string' ? Number(raw) : raw;
  if (typeof value !== 'number' || !Number.isInteger(value)) return null;
  if (value < 1 || value > MAX_LIMIT) return null;
  return value;
}

export interface AgentCoreDeps {
  fetchFn: FetchLike;
  env: AgentEnv;
  now: () => number;
}

async function getAvailability(
  deps: AgentCoreDeps,
  ctx: AgentKeyContext,
): Promise<DataResult> {
  const businessRows = await restGetRows(
    deps.env,
    deps.fetchFn,
    `businesses?select=id,name,timezone,opening_hours&id=eq.${encodeURIComponent(ctx.businessId)}&limit=1`,
  );
  if (!businessRows || businessRows.length === 0) return upstreamUnavailable();
  const business = businessRows[0];
  const from = new Date(deps.now()).toISOString();
  const booked = await restGetRows(
    deps.env,
    deps.fetchFn,
    `bookings?select=id,service_name,scheduled_for,status&business_id=eq.${encodeURIComponent(ctx.businessId)}&scheduled_for=gte.${encodeURIComponent(from)}&status=in.(pending,confirmed)&order=scheduled_for.asc&limit=${BOOKED_TIMES_LIMIT}`,
  );
  if (!booked) return upstreamUnavailable();
  return {
    status: 200,
    body: {
      business: {
        id: business.id,
        name: business.name,
        timezone: business.timezone,
      },
      opening_hours: business.opening_hours ?? {},
      booked_times: booked,
      note: 'Bookings are requests the business confirms; Chatsuki has no fixed slot grid. Booked times are the upcoming pending and confirmed bookings.',
    },
  };
}

async function listBookings(
  deps: AgentCoreDeps,
  ctx: AgentKeyContext,
  limit: number,
): Promise<DataResult> {
  const rows = await restGetRows(
    deps.env,
    deps.fetchFn,
    `bookings?select=id,service_name,customer_name,customer_mobile,scheduled_for,status,source,notes,created_at,updated_at&business_id=eq.${encodeURIComponent(ctx.businessId)}&order=created_at.desc&limit=${limit}`,
  );
  if (!rows) return upstreamUnavailable();
  return { status: 200, body: { bookings: rows } };
}

async function listOrders(
  deps: AgentCoreDeps,
  ctx: AgentKeyContext,
  limit: number,
): Promise<DataResult> {
  const rows = await restGetRows(
    deps.env,
    deps.fetchFn,
    `orders?select=id,created_at,contact_name,mobile,business_name,business_type,plan,plan_price,deposit_due,status,source&business_id=eq.${encodeURIComponent(ctx.businessId)}&order=created_at.desc&limit=${limit}`,
  );
  if (!rows) {
    const probe = await restGetRows(deps.env, deps.fetchFn, 'orders?select=id&limit=1');
    if (probe) return { status: 200, body: { orders: [], note: 'orders.business_id is not available yet, so no scoped orders can be returned.' } };
    return upstreamUnavailable();
  }
  return { status: 200, body: { orders: rows } };
}

async function listLeads(
  deps: AgentCoreDeps,
  ctx: AgentKeyContext,
  limit: number,
): Promise<DataResult> {
  const rows = await restGetRows(
    deps.env,
    deps.fetchFn,
    `leads?select=id,created_at,name,mobile,business_type,schedule,language,source,status&business_id=eq.${encodeURIComponent(ctx.businessId)}&order=created_at.desc&limit=${limit}`,
  );
  if (!rows) {
    const probe = await restGetRows(deps.env, deps.fetchFn, 'leads?select=id&limit=1');
    if (probe) return { status: 200, body: { leads: [], note: 'leads.business_id is not available yet, so no scoped leads can be returned.' } };
    return upstreamUnavailable();
  }
  return { status: 200, body: { leads: rows } };
}

/*
  Booking field caps, in characters, applied to the trimmed value:
  the same caps and the same field order as the desk booking flow
  (api/desk.ts, GT-291), so an agent booking is validated exactly
  like a desk booking. name, contact, service, and preferred are
  required; notes is optional.
*/
const BOOKING_CAPS = {
  name: 120,
  contact: 120,
  service: 160,
  preferred: 160,
  notes: 500,
} as const;

type BookingField = keyof typeof BOOKING_CAPS;

function readBookingField(
  raw: unknown,
  field: BookingField,
  required: boolean,
): { ok: true; value: string } | { ok: false } {
  if (raw === undefined || raw === null) {
    return required ? { ok: false } : { ok: true, value: '' };
  }
  if (typeof raw !== 'string') return { ok: false };
  const value = raw.trim();
  if (required && value.length === 0) return { ok: false };
  if (value.length > BOOKING_CAPS[field]) return { ok: false };
  return { ok: true, value };
}

/*
  One agent booking row, written with the service role through the
  same REST shape as createDeskBooking (api/desk.ts), with two
  differences: the source is "agent", and the created row is
  returned so the API can hand the booking id back. The business is
  always the key's business; scheduled_for is filled only when the
  preferred text parses as a direct date and time, exactly as the
  desk flow does, so no slot is ever invented.
*/
async function createAgentBooking(
  deps: AgentCoreDeps,
  ctx: AgentKeyContext,
  input: {
    name: string;
    contact: string;
    service: string;
    preferred: string;
    partySize?: number;
    notes?: string;
  },
): Promise<DataResult> {
  const base = supabaseBase(deps.env);
  const svc = serviceHeaders(deps.env);
  if (!base || !svc) return upstreamUnavailable();
  const noteLines = [
    `Preferred: ${input.preferred}`,
    `Contact: ${input.contact}`,
  ];
  if (input.partySize !== undefined) {
    noteLines.push(`Party size: ${input.partySize}`);
  }
  if (input.notes) noteLines.push(input.notes);
  try {
    const res = await fetchWithTimeout(
      `${base}/rest/v1/bookings`,
      {
        method: 'POST',
        headers: {
          ...svc,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({
          business_id: ctx.businessId,
          service_name: input.service,
          customer_name: input.name,
          customer_mobile: input.contact,
          scheduled_for: parsePreferredSchedule(input.preferred),
          status: 'pending',
          source: 'agent',
          notes: noteLines.join('\n'),
        }),
      },
      SHEET_TIMEOUT_MS,
      deps.fetchFn,
    );
    if (!res.ok) {
      console.error(`[agent-booking] class=http_${res.status ?? 'unknown'}`);
      return upstreamUnavailable();
    }
    const rows = (await res.json().catch(() => null)) as
      | Array<{ id?: unknown }>
      | null;
    const id =
      Array.isArray(rows) && typeof rows[0]?.id === 'string' ? rows[0].id : null;
    return { status: 201, body: { ok: true, booking_id: id, status: 'pending' } };
  } catch (err) {
    console.error(
      `[agent-booking] class=${err instanceof Error ? err.name : 'fetch_error'}`,
    );
    return upstreamUnavailable();
  }
}

/*
  Validate and create a booking from a raw payload (the REST body or
  an MCP tool's arguments; both take the same flat field shape). A
  business_id in the payload that disagrees with the key's business
  is rejected; the key's business is the only one ever written.
*/
async function createBookingFromPayload(
  deps: AgentCoreDeps,
  ctx: AgentKeyContext,
  payload: unknown,
): Promise<DataResult> {
  if (!isPlainRecord(payload)) {
    return { status: 400, body: { error: 'invalid_booking', field: 'body' } };
  }
  const input = isPlainRecord(payload.booking) ? payload.booking : payload;
  for (const carrier of [payload, input]) {
    const claimed = (carrier as { business_id?: unknown }).business_id;
    if (claimed !== undefined && claimed !== null) {
      if (typeof claimed !== 'string') {
        return {
          status: 400,
          body: { error: 'invalid_booking', field: 'business_id' },
        };
      }
      if (claimed !== ctx.businessId) {
        return { status: 400, body: { error: 'business_mismatch' } };
      }
    }
  }
  const name = readBookingField(input.name, 'name', true);
  if (!name.ok) {
    return { status: 400, body: { error: 'invalid_booking', field: 'name' } };
  }
  const contact = readBookingField(input.contact, 'contact', true);
  if (!contact.ok) {
    return { status: 400, body: { error: 'invalid_booking', field: 'contact' } };
  }
  const service = readBookingField(input.service, 'service', true);
  if (!service.ok) {
    return { status: 400, body: { error: 'invalid_booking', field: 'service' } };
  }
  const preferred = readBookingField(input.preferred, 'preferred', true);
  if (!preferred.ok) {
    return {
      status: 400,
      body: { error: 'invalid_booking', field: 'preferred' },
    };
  }
  const partySize = validatePartySize(input.partySize);
  if (!partySize.ok) {
    return {
      status: 400,
      body: { error: 'invalid_booking', field: 'partySize' },
    };
  }
  const notes = readBookingField(input.notes, 'notes', false);
  if (!notes.ok) {
    return { status: 400, body: { error: 'invalid_booking', field: 'notes' } };
  }
  return createAgentBooking(deps, ctx, {
    name: name.value,
    contact: contact.value,
    service: service.value,
    preferred: preferred.value,
    partySize: partySize.value,
    notes: notes.value || undefined,
  });
}

/* ------------------------------------------------------------------ */
/* MCP: a hand-rolled JSON-RPC 2.0 handler (streamable HTTP, POST).    */
/* The five tools wrap the same core functions as the REST endpoints,  */
/* so the MCP surface can never see more than the REST surface does.   */
/* ------------------------------------------------------------------ */

export const AGENT_TOOLS = [
  {
    name: 'get_availability',
    description:
      'Get the business opening hours, timezone, and upcoming booked times for the business this API key belongs to.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'list_bookings',
    description:
      'List the most recent bookings for the business this API key belongs to.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: MAX_LIMIT },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'create_booking',
    description:
      'Create a booking request for the business this API key belongs to. The booking lands as pending; the business confirms the time.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        contact: { type: 'string' },
        service: { type: 'string' },
        preferred: { type: 'string' },
        partySize: { type: 'integer', minimum: 1, maximum: 200 },
        notes: { type: 'string' },
      },
      required: ['name', 'contact', 'service', 'preferred'],
      additionalProperties: false,
    },
  },
  {
    name: 'list_orders',
    description:
      'List the most recent orders for the business this API key belongs to.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: MAX_LIMIT },
      },
      additionalProperties: false,
    },
  },
  {
    name: 'list_leads',
    description:
      'List the most recent leads linked to the business this API key belongs to.',
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: MAX_LIMIT },
      },
      additionalProperties: false,
    },
  },
] as const;

type AgentToolName = (typeof AGENT_TOOLS)[number]['name'];

async function runAgentTool(
  deps: AgentCoreDeps,
  ctx: AgentKeyContext,
  name: string,
  args: Record<string, unknown>,
): Promise<DataResult | null> {
  switch (name as AgentToolName) {
    case 'get_availability':
      return getAvailability(deps, ctx);
    case 'list_bookings': {
      const limit = parseLimit(args.limit);
      if (limit === null) {
        return { status: 400, body: { error: 'invalid_request', field: 'limit' } };
      }
      return listBookings(deps, ctx, limit);
    }
    case 'create_booking':
      return createBookingFromPayload(deps, ctx, args);
    case 'list_orders': {
      const limit = parseLimit(args.limit);
      if (limit === null) {
        return { status: 400, body: { error: 'invalid_request', field: 'limit' } };
      }
      return listOrders(deps, ctx, limit);
    }
    case 'list_leads': {
      const limit = parseLimit(args.limit);
      if (limit === null) {
        return { status: 400, body: { error: 'invalid_request', field: 'limit' } };
      }
      return listLeads(deps, ctx, limit);
    }
    default:
      return null;
  }
}

interface JsonRpcReply {
  status: number;
  body: Record<string, unknown> | null;
}

function rpcError(
  id: unknown,
  code: number,
  message: string,
): Record<string, unknown> {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } };
}

async function handleMcpMessage(
  deps: AgentCoreDeps,
  ctx: AgentKeyContext,
  message: unknown,
): Promise<Record<string, unknown> | null> {
  if (!isPlainRecord(message)) {
    return rpcError(null, -32600, 'Invalid request');
  }
  const id = message.id;
  const isNotification = id === undefined || id === null;
  const method = message.method;
  if (typeof method !== 'string') {
    return isNotification ? null : rpcError(id, -32600, 'Invalid request');
  }
  if (method === 'initialize') {
    return {
      jsonrpc: '2.0',
      id: id ?? null,
      result: {
        protocolVersion: '2025-03-26',
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: 'chatsuki-agent', version: '1.0.0' },
      },
    };
  }
  if (method === 'ping') {
    return isNotification ? null : { jsonrpc: '2.0', id, result: {} };
  }
  if (method === 'tools/list') {
    return {
      jsonrpc: '2.0',
      id: id ?? null,
      result: { tools: AGENT_TOOLS },
    };
  }
  if (method === 'tools/call') {
    const params = isPlainRecord(message.params) ? message.params : {};
    const name = typeof params.name === 'string' ? params.name : '';
    const args = isPlainRecord(params.arguments) ? params.arguments : {};
    const result = await runAgentTool(deps, ctx, name, args);
    if (!result) {
      return rpcError(id, -32602, `Unknown tool: ${name || '(missing)'}`);
    }
    return {
      jsonrpc: '2.0',
      id: id ?? null,
      result: {
        content: [{ type: 'text', text: JSON.stringify(result.body) }],
        isError: result.status >= 400,
      },
    };
  }
  if (isNotification) return null;
  return rpcError(id, -32601, `Method not found: ${method}`);
}

async function handleMcp(
  deps: AgentCoreDeps,
  ctx: AgentKeyContext,
  rawBody: unknown,
): Promise<JsonRpcReply> {
  let parsed: unknown = rawBody;
  if (typeof rawBody === 'string') {
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return { status: 200, body: rpcError(null, -32700, 'Parse error') };
    }
  }
  if (Array.isArray(parsed)) {
    /* The streamable HTTP transport carries one message per POST. */
    return { status: 200, body: rpcError(null, -32600, 'Invalid request') };
  }
  const reply = await handleMcpMessage(deps, ctx, parsed);
  if (!reply) return { status: 202, body: null };
  return { status: 200, body: reply };
}

/* ------------------------------------------------------------------ */
/* HTTP routing: one handler for every /api/agent/* path.              */
/* ------------------------------------------------------------------ */

function routeSegments(req: AgentRequest): string[] {
  if (typeof req.url === 'string' && req.url.length > 0) {
    try {
      const pathname = new URL(req.url, 'http://localhost').pathname;
      const parts = pathname.split('/').filter((part) => part.length > 0);
      if (parts[0] === 'api' && parts[1] === 'agent') return parts.slice(2);
      return parts;
    } catch {
      /* fall through to the query fallback */
    }
  }
  const slug = req.query?.slug;
  if (Array.isArray(slug)) return slug.map(String);
  if (typeof slug === 'string' && slug.length > 0) return [slug];
  return [];
}

function queryParam(req: AgentRequest, name: string): string | undefined {
  if (typeof req.url === 'string' && req.url.length > 0) {
    try {
      return new URL(req.url, 'http://localhost').searchParams.get(name) ?? undefined;
    } catch {
      return undefined;
    }
  }
  const value = req.query?.[name];
  return Array.isArray(value) ? value[0] : value;
}

export interface AgentHandlerDeps {
  fetchFn?: FetchLike;
  env?: AgentEnv;
  now?: () => number;
}

/*
  Factory handler, same test seam as createChatHandler and
  createDeskHandler: tests inject a fetch and an environment and
  drive the whole surface in-process.
*/
export function createAgentHandler(deps: AgentHandlerDeps = {}) {
  const fetchFn: FetchLike = deps.fetchFn ?? (fetch as unknown as FetchLike);
  const env: AgentEnv = deps.env ?? process.env;
  const now = deps.now ?? Date.now;
  const core: AgentCoreDeps = { fetchFn, env, now };

  return async function handler(req: AgentRequest, res: AgentResponse) {
    const method = (req.method ?? 'GET').toUpperCase();
    const segments = routeSegments(req);
    const route = segments.join('/');
    const endpoint = `/api/agent/${route}`;

    /*
      Auth runs before routing for every path under /api/agent, so
      an unknown path without a key is the same 401 as a known one,
      and route existence never leaks to keyless callers.
    */
    const ctx = await authenticateAgentKey(env, fetchFn, req.headers);
    if (!ctx) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }

    if (isKeyThrottled(ctx.keyId, now())) {
      await recordUsage(env, fetchFn, ctx, endpoint, method, 429, now());
      res.status(429).json({ error: 'rate_limited' });
      return;
    }

    let result: DataResult;
    if (route === 'mcp') {
      if (method !== 'POST') {
        result = { status: 405, body: { error: 'method_not_allowed' } };
      } else if (isBodyTooLarge(req.body)) {
        result = { status: 400, body: { error: 'payload_too_large' } };
      } else {
        const reply = await handleMcp(core, ctx, req.body);
        await recordUsage(env, fetchFn, ctx, endpoint, method, reply.status, now());
        res.status(reply.status).json(reply.body ?? {});
        return;
      }
      await recordUsage(env, fetchFn, ctx, endpoint, method, result.status, now());
      res.status(result.status).json(result.body);
      return;
    }

    if (route === 'availability' && method === 'GET') {
      result = await getAvailability(core, ctx);
    } else if (route === 'bookings' && method === 'GET') {
      const limit = parseLimit(queryParam(req, 'limit'));
      result =
        limit === null
          ? { status: 400, body: { error: 'invalid_request', field: 'limit' } }
          : await listBookings(core, ctx, limit);
    } else if (route === 'bookings' && method === 'POST') {
      let body: unknown = req.body;
      if (typeof body === 'string') {
        try {
          body = JSON.parse(body);
        } catch {
          body = null;
        }
      }
      result = isBodyTooLarge(body)
        ? { status: 400, body: { error: 'payload_too_large' } }
        : await createBookingFromPayload(core, ctx, body);
    } else if (route === 'orders' && method === 'GET') {
      const limit = parseLimit(queryParam(req, 'limit'));
      result =
        limit === null
          ? { status: 400, body: { error: 'invalid_request', field: 'limit' } }
          : await listOrders(core, ctx, limit);
    } else if (route === 'leads' && method === 'GET') {
      const limit = parseLimit(queryParam(req, 'limit'));
      result =
        limit === null
          ? { status: 400, body: { error: 'invalid_request', field: 'limit' } }
          : await listLeads(core, ctx, limit);
    } else if (
      route === 'availability' ||
      route === 'bookings' ||
      route === 'orders' ||
      route === 'leads'
    ) {
      result = { status: 405, body: { error: 'method_not_allowed' } };
    } else {
      result = { status: 404, body: { error: 'not_found' } };
    }

    await recordUsage(env, fetchFn, ctx, endpoint, method, result.status, now());
    res.status(result.status).json(result.body);
  };
}

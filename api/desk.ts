/*
  GT-264: the free channel-shift web desk endpoint.

  POST /api/desk  { business: "<business id>", messages: [{ role, text }], lang }
  Returns { reply }.

  This is the per-business sibling of POST /api/chat. The website widget
  answers as Chatsuki's own desk from the house sheet; this endpoint
  answers as ONE named business's front desk, grounded on that
  business's own price sheet through the shared core in api/chat.ts
  (generateGroundedReply with businessId, the GT-261 persona framing).
  A business with no published sheet answers under NO_SHEET_PRICE_BLOCK:
  no prices, ever, and never Chatsuki's prices. An unknown business id
  returns a clean 404 and the model is never called.

  The public identifier is the businesses row id (a UUID) or, since
  GT-306, the business's desk slug (database/016): a short unique
  name the owner picks in the dashboard, so the shared link can be
  /desk/kape-kalma instead of /desk/<uuid>. Resolution accepts either
  form and returns the canonical row id, which stays the key every
  other table uses; the UUID URL keeps working forever.

  GET /api/desk?business=<id> returns { name } for the desk page heading,
  or the same 404. It exposes the business display name only.

  Guards mirror the widget handler: POST only for chat, 500 characters
  per message and last 12 messages of history (sanitizeMessages), a
  best-effort in-memory per-IP throttle (10 requests per minute), and
  the widget's 30 user-message session cap (CHAT_SESSION_CAP in
  src/utils/chatClient.ts), enforced here on the raw payload.

  GT-291: the same POST also takes a structured booking action,
  { business, action: "booking", booking: { name, contact, service,
  preferred, notes? } }, and writes one row to the bookings table
  (database/007_bookings.sql) with the service role. The throttle and
  the business resolution run first, exactly as for chat, so an
  unknown or malformed business id is the same 404 and a throttled
  request is the same 429. A booking never promises a slot: the row
  lands as status "pending" and the business confirms the time.
*/

import {
  checkDurableThrottle,
  extractClientIp,
  generateGroundedReply,
  pruneThrottleHits,
  sanitizeMessages,
  fetchWithTimeout,
  SHEET_TIMEOUT_MS,
  UPSTREAM_FALLBACK_REPLY,
  type FetchLike,
} from './chat.js';
import {
  isBodyTooLarge,
  isPlainRecord,
  langForReply,
  parseLangStrict,
  validateMessagesPayload,
  validatePartySize,
} from './_validateCore.js';

declare const process: { env: Record<string, string | undefined> };

interface DeskRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

interface DeskResponse {
  status: (code: number) => DeskResponse;
  json: (body: unknown) => void;
}

const THROTTLE_WINDOW_MS = 60_000;
const THROTTLE_MAX = 10;
const SESSION_USER_CAP = 30;
const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

const hits = new Map<string, number[]>();

let noIpCounter = 0;

/*
  GT-290 B1: same expired entry pruning as api/chat.ts (see
  pruneThrottleHits there). Entries for IPs that never return are
  deleted once their timestamps are all outside the window, instead
  of staying in the map for the life of the instance. Throttle
  semantics are unchanged.
*/
const PRUNE_THRESHOLD = 256;

export function throttleEntryCountForTest(): number {
  return hits.size + getHits.size + bookingBusinessHits.size;
}

export function pruneThrottleForTest(now: number): void {
  pruneThrottleHits(hits, now);
  pruneThrottleHits(getHits, now);
  pruneThrottleHits(bookingBusinessHits, now);
}

function checkThrottle(map: Map<string, number[]>, ip: string, now: number, max: number = THROTTLE_MAX): boolean {
  if (map.size > PRUNE_THRESHOLD) {
    pruneThrottleHits(map, now);
  }
  const recent = (map.get(ip) ?? []).filter((t) => now - t < THROTTLE_WINDOW_MS);
  recent.push(now);
  map.set(ip, recent);
  return recent.length > max;
}

function isThrottled(ip: string, now: number): boolean {
  return checkThrottle(hits, ip, now);
}

/*
  GT-290 B1: the GET name lookup gets its own throttle map. It was
  the one unthrottled path in this file and costs one Supabase REST
  call per request, so an unauthenticated loop could burn function
  and database quota with nothing but repeated requests. It uses a
  separate map so a page load never consumes the chat budget for the
  same IP, and chat traffic never blocks the page heading lookup.
*/
const getHits = new Map<string, number[]>();
const bookingBusinessHits = new Map<string, number[]>();
const BOOKING_BUSINESS_MAX = 20;

function isGetThrottled(ip: string, now: number): boolean {
  return checkThrottle(getHits, ip, now);
}

/*
  GT-264: the tl variants below are Taglish, matching the shared
  core's replyLanguageLine rule (owner order: Tagalog mode replies in
  the natural Tagalog and English mix, never formal pure Tagalog).
*/
const BUSY_REPLY = {
  en: 'We are answering a few customers at once right now. Please give us a few seconds and ask again.',
  tl: 'Busy lang kami ngayon, maraming sinasagot sabay-sabay. Wait lang ng ilang segundo tapos magtanong ulit.',
} as const;

const SESSION_FULL_REPLY = {
  en: 'This chat session has reached its limit. Please refresh the page to start a new conversation.',
  tl: 'Na-reach na ng chat session na ito ang limit niya. I-refresh lang ang page para mag-start ng bagong conversation.',
} as const;

export interface BusinessIdentity {
  id: string;
  name: string;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/*
  Existence and display name for one business identifier, read with
  the service role key. GT-306: the identifier is the row UUID or the
  business's desk slug (database/016); a UUID-shaped value queries by
  id, anything else queries by slug, and either way the canonical row
  id comes back, so bookings and sheet reads key on the id exactly as
  before. An unknown slug gets the same null (and therefore the same
  404) as an unknown id. Returns null on any gap (not configured,
  fetch error, no such row): the endpoint treats every gap as "no
  such business" and answers 404 rather than guessing.
*/
export async function loadBusinessIdentity(
  env: Record<string, string | undefined>,
  fetchFn: FetchLike,
  identifier: string,
): Promise<BusinessIdentity | null> {
  const base = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!base || !key || !identifier) return null;
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  const column = UUID_PATTERN.test(identifier) ? 'id' : 'slug';
  try {
    const res = await fetchWithTimeout(
      `${base}/rest/v1/businesses?select=id,name&${column}=eq.${encodeURIComponent(identifier)}&limit=1`,
      { headers },
      SHEET_TIMEOUT_MS,
      fetchFn,
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ id?: unknown; name?: unknown }> | null;
    const first = Array.isArray(rows) ? rows[0] : undefined;
    if (!first || typeof first.id !== 'string') return null;
    const name =
      typeof first.name === 'string' && first.name.trim()
        ? first.name.trim()
        : 'this business';
    return { id: first.id, name };
  } catch {
    return null;
  }
}

export interface DeskBookingInput {
  businessId: string;
  name: string;
  contact: string;
  service: string;
  preferred: string;
  /* GT-292: optional, validated as an integer from 1 to 200. */
  partySize?: number;
  notes?: string;
}

const MONTH_NAME_PATTERN =
  /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\b/i;

/*
  GT-303: parse a visitor's preferred schedule into an ISO timestamp
  only when the text is directly date-like and parseable. The value
  must contain a digit and a date or time marker (a dash, a slash, a
  colon, or a month name), and Date.parse must succeed. Plain free
  text such as "tomorrow 6pm" or "Friday evening" returns null, so
  no slot is ever invented from words a human still has to confirm.

  GT-308: a timezone-less value is the visitor's wall-clock time at
  the business, and businesses run on Asia/Manila (UTC+8, no DST;
  database/000, businesses.timezone default). Date.parse resolves a
  naive value in the runtime zone, which is UTC on Vercel, so a
  naive "2026-12-25 18:30" used to land at 18:30 UTC, 02:30 the
  next day in Manila. Naive values are now shifted by the Manila
  offset after parsing, which reinterprets the same wall-clock
  fields as Manila time. A value carrying an explicit zone (a
  trailing Z, a numeric offset, or a GMT/UTC marker) keeps its own
  offset untouched.

  GT-335 F-25: the shift above only holds while the runtime zone
  is UTC. Under any other runtime zone Date.parse already applies
  that zone, so the shift double-applies and a naive 18:00 lands
  8 hours early. Naive values are therefore decomposed into
  wall-clock fields first and read as Manila time directly, so the
  result no longer depends on the runtime zone at all.
  GT-342 B-02: the decomposer now also covers day-first order
  and bare-hour shapes, with and without minutes, and a naive
  value in a shape the decomposer does not cover returns null
  instead of taking the old parse-then-shift path, so no
  uncovered shape can ever land 8 hours off.
*/
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;
const EXPLICIT_ZONE_PATTERN = /(?:\bGMT\b|\bUTC\b|z$|[+-]\d{2}:?\d{2}$)/i;
const NAIVE_ISO_PATTERN =
  /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[T ](\d{1,2})(?::(\d{2})(?::(\d{2})(?:\.\d+)?)?)?)?$/;
const NAIVE_MONTH_PATTERN =
  /^(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\.?\s+(\d{1,2}),?\s+(\d{4})(?:\s+(?:at\s+)?(\d{1,2})(?::(\d{2})(?::(\d{2}))?)?\s*([ap]m)?)?$/i;
const NAIVE_DAY_FIRST_PATTERN =
  /^(\d{1,2})\s+(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\.?\s+(\d{4})(?:\s+(?:at\s+)?(\d{1,2})(?::(\d{2})(?::(\d{2}))?)?\s*([ap]m)?)?$/i;
const MONTH_INDEX: Record<string, number> = {
  january: 0,
  jan: 0,
  february: 1,
  feb: 1,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  may: 4,
  june: 5,
  jun: 5,
  july: 6,
  jul: 6,
  august: 7,
  aug: 7,
  september: 8,
  sep: 8,
  sept: 8,
  october: 9,
  oct: 9,
  november: 10,
  nov: 10,
  december: 11,
  dec: 11,
};

/* Read a naive date-like value as Manila wall-clock time, without
   letting the runtime zone touch the fields. Returns null when the
   shape is not one the decomposer covers. */
function parseNaiveAsManila(trimmed: string): number | null {
  const iso = NAIVE_ISO_PATTERN.exec(trimmed);
  if (iso) {
    const year = Number(iso[1]);
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    const hour = iso[4] === undefined ? 0 : Number(iso[4]);
    const minute = iso[5] === undefined ? 0 : Number(iso[5]);
    const second = iso[6] === undefined ? 0 : Number(iso[6]);
    const parsed = Date.parse(
      `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:${String(second).padStart(2, '0')}+08:00`,
    );
    return Number.isNaN(parsed) ? null : parsed;
  }
  const named = NAIVE_MONTH_PATTERN.exec(trimmed);
  if (named) {
    const month = MONTH_INDEX[named[1].toLowerCase()];
    if (month === undefined) return null;
    const day = Number(named[2]);
    const year = Number(named[3]);
    let hour = named[4] === undefined ? 0 : Number(named[4]);
    const minute = named[5] === undefined ? 0 : Number(named[5]);
    const second = named[6] === undefined ? 0 : Number(named[6]);
    const marker = named[7]?.toLowerCase();
    if (marker === 'pm' && hour < 12) hour += 12;
    if (marker === 'am' && hour === 12) hour = 0;
    const utc = Date.UTC(year, month, day, hour, minute, second);
    if (Number.isNaN(utc)) return null;
    const check = new Date(utc);
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month ||
      check.getUTCDate() !== day ||
      check.getUTCHours() !== hour ||
      check.getUTCMinutes() !== minute ||
      check.getUTCSeconds() !== second
    ) {
      return null;
    }
    return utc - MANILA_OFFSET_MS;
  }
  const dayFirst = NAIVE_DAY_FIRST_PATTERN.exec(trimmed);
  if (dayFirst) {
    const month = MONTH_INDEX[dayFirst[2].toLowerCase()];
    if (month === undefined) return null;
    const day = Number(dayFirst[1]);
    const year = Number(dayFirst[3]);
    let hour = dayFirst[4] === undefined ? 0 : Number(dayFirst[4]);
    const minute = dayFirst[5] === undefined ? 0 : Number(dayFirst[5]);
    const second = dayFirst[6] === undefined ? 0 : Number(dayFirst[6]);
    const marker = dayFirst[7]?.toLowerCase();
    if (marker === 'pm' && hour < 12) hour += 12;
    if (marker === 'am' && hour === 12) hour = 0;
    const utc = Date.UTC(year, month, day, hour, minute, second);
    if (Number.isNaN(utc)) return null;
    const check = new Date(utc);
    if (
      check.getUTCFullYear() !== year ||
      check.getUTCMonth() !== month ||
      check.getUTCDate() !== day ||
      check.getUTCHours() !== hour ||
      check.getUTCMinutes() !== minute ||
      check.getUTCSeconds() !== second
    ) {
      return null;
    }
    return utc - MANILA_OFFSET_MS;
  }
  return null;
}

export function parsePreferredSchedule(
  preferred: string | undefined | null,
): string | null {
  if (!preferred) return null;
  const trimmed = preferred.trim();
  if (!trimmed) return null;
  if (!/\d/.test(trimmed)) return null;
  if (
    !trimmed.includes('-') &&
    !trimmed.includes('/') &&
    !trimmed.includes(':') &&
    !MONTH_NAME_PATTERN.test(trimmed)
  ) {
    return null;
  }
  /* GT-342 B-02: try the decomposer first. Several covered shapes
     (bare-hour ISO, "6pm" with no space, "at 6:00 PM") are NaN
     under Date.parse in Node 24, so checking Date.parse first
     would return null before the decomposer ever runs. */
  const manila = parseNaiveAsManila(trimmed);
  if (manila !== null) return new Date(manila).toISOString();
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) return null;
  if (EXPLICIT_ZONE_PATTERN.test(trimmed)) return new Date(parsed).toISOString();
  /* GT-342 B-02: no uncovered naive shape takes the old
     parse-then-shift path. Returning null keeps the preferred
     text in the booking notes for the business to confirm. */
  return null;
}

/*
  GT-291: one structured booking row, written with the service role
  key through the same REST pattern as loadBusinessIdentity. The
  visitor's preferred time is kept in the notes (with the contact
  repeated there for the owner's alert and sheet views). GT-303:
  scheduled_for is filled only when the preferred text parses as a
  direct date and time through parsePreferredSchedule; otherwise it
  stays null until the business confirms an actual slot. Returns
  false on any gap or upstream failure; the handler maps that to a
  plain 502 and never forwards upstream bodies.
*/
export async function createDeskBooking(
  env: Record<string, string | undefined>,
  fetchFn: FetchLike,
  booking: DeskBookingInput,
): Promise<boolean> {
  const base = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!base || !key) return false;
  const noteLines = [
    `Preferred: ${booking.preferred}`,
    `Contact: ${booking.contact}`,
  ];
  /*
    GT-292: party size rides in the notes, following the Preferred
    and Contact line pattern. No new column and no schema change:
    migration 007 is still pending owner application and is not
    edited by this pass.
  */
  if (booking.partySize !== undefined) {
    noteLines.push(`Party size: ${booking.partySize}`);
  }
  if (booking.notes) noteLines.push(booking.notes);
  try {
    const since = new Date(Date.now() - 10 * 60_000).toISOString();
    const dupeRes = await fetchWithTimeout(
      `${base}/rest/v1/bookings?select=id,notes&business_id=eq.${encodeURIComponent(booking.businessId)}&customer_mobile=eq.${encodeURIComponent(booking.contact)}&service_name=eq.${encodeURIComponent(booking.service)}&created_at=gte.${encodeURIComponent(since)}&limit=5`,
      { headers: { apikey: key, Authorization: `Bearer ${key}` } },
      SHEET_TIMEOUT_MS,
      fetchFn,
    );
    if (dupeRes.ok) {
      const rows = (await dupeRes.json()) as Array<{ notes?: unknown }> | null;
      if (Array.isArray(rows) && rows.some((r) => typeof r.notes === 'string' && r.notes.includes(`Preferred: ${booking.preferred}`))) {
        return true;
      }
    }
    const res = await fetchWithTimeout(
      `${base}/rest/v1/bookings`,
      {
        method: 'POST',
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({
          business_id: booking.businessId,
          service_name: booking.service,
          customer_name: booking.name,
          customer_mobile: booking.contact,
          scheduled_for: parsePreferredSchedule(booking.preferred),
          status: 'pending',
          source: 'desk',
          notes: noteLines.join('\n'),
        }),
      },
      SHEET_TIMEOUT_MS,
      fetchFn,
    );
    if (!res.ok) {
      /*
        GT-306: a failed booking write used to be silent (the handler
        mapped it to a plain 502 and nothing was logged anywhere).
        The failure now leaves a structured server-side line: stable
        tag, error class only, never the booking's contents.
      */
      console.error(`[desk-booking] class=http_${res.status ?? 'unknown'}`);
    }
    return res.ok;
  } catch (err) {
    console.error(
      `[desk-booking] class=${err instanceof Error ? err.name : 'fetch_error'}`,
    );
    return false;
  }
}

/*
  GT-291: booking field caps, in characters, applied to the trimmed
  value. name, contact, service, and preferred are required; notes is
  optional. The first failing field names the 400 response.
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

export interface DeskHandlerDeps {
  fetchFn?: FetchLike;
  env?: Record<string, string | undefined>;
  now?: () => number;
}

/*
  Factory handler, same test seam as createChatHandler: tests inject a
  fetch and an environment and drive the whole endpoint in-process.
*/
export function createDeskHandler(deps: DeskHandlerDeps = {}) {
  const fetchFn: FetchLike = deps.fetchFn ?? (fetch as unknown as FetchLike);
  const env = deps.env ?? process.env;
  const now = deps.now ?? Date.now;

  return async function handler(req: DeskRequest, res: DeskResponse) {
    if (req.method === 'GET') {
      const getClientIp = extractClientIp(req.headers);
      const getThrottleKey = getClientIp ?? `no-ip:${now()}:${++noIpCounter}`;
      if (isGetThrottled(getThrottleKey, now())) {
        res.status(429).json({ error: 'rate_limited' });
        return;
      }
      /*
        GT-291: durable shared throttle (011_rate_limits.sql), fail
        open: a null result leaves the in-memory decision as the gate.
        GT-303: the durable key keeps the literal 'unknown' fallback.
      */
      if (
        (await checkDurableThrottle(env, fetchFn, 'desk-get', getClientIp ?? 'unknown')) === true
      ) {
        res.status(429).json({ error: 'rate_limited' });
        return;
      }
      const raw = req.query?.business;
      const identifier = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? '';
      if (!IDENTIFIER_PATTERN.test(identifier)) {
        res.status(404).json({ error: 'business_not_found' });
        return;
      }
      const identity = await loadBusinessIdentity(env, fetchFn, identifier);
      if (!identity) {
        res.status(404).json({ error: 'business_not_found' });
        return;
      }
      res.status(200).json({ name: identity.name });
      return;
    }

    if (req.method !== 'POST') {
      res.status(405).json({ error: 'method_not_allowed' });
      return;
    }

    let body: unknown = req.body;
    let bodyParseFailed = false;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = null;
        bodyParseFailed = true;
      }
    }
    const record = (isPlainRecord(body) ? body : {}) as {
      business?: unknown;
      messages?: unknown;
      lang?: unknown;
      action?: unknown;
      booking?: unknown;
    };
    const replyLang = langForReply(record.lang);

    const clientIp = extractClientIp(req.headers);
    const throttleKey = clientIp ?? `no-ip:${now()}:${++noIpCounter}`;
    if (isThrottled(throttleKey, now())) {
      res.status(429).json({ reply: BUSY_REPLY[replyLang] });
      return;
    }
    /*
      GT-291: durable shared throttle (011_rate_limits.sql), fail
      open: a null result leaves the in-memory decision as the gate.
      GT-303: the durable key keeps the literal 'unknown' fallback.
    */
    if ((await checkDurableThrottle(env, fetchFn, 'desk', clientIp ?? 'unknown')) === true) {
      res.status(429).json({ reply: BUSY_REPLY[replyLang] });
      return;
    }

    /*
      GT-292: strict payload validation (api/_validateCore.ts),
      shared with /api/chat. A malformed body, an oversized body, an
      invalid lang, or a non-string action is a clean 400 before any
      business lookup or upstream call. Throttle runs first, as
      before, so a throttled IP still gets 429.
    */
    if (bodyParseFailed || !isPlainRecord(body)) {
      res.status(400).json({ error: 'invalid_request', field: 'body' });
      return;
    }
    if (isBodyTooLarge(body)) {
      res.status(400).json({ error: 'payload_too_large' });
      return;
    }
    const lang = parseLangStrict(record.lang);
    if (lang === null) {
      res.status(400).json({ error: 'invalid_request', field: 'lang' });
      return;
    }
    if (
      record.action !== undefined &&
      record.action !== null &&
      typeof record.action !== 'string'
    ) {
      res.status(400).json({ error: 'invalid_request', field: 'action' });
      return;
    }

    const identifier =
      typeof record.business === 'string' ? record.business.trim() : '';
    if (!identifier) {
      res.status(400).json({ error: 'business_required' });
      return;
    }
    if (!IDENTIFIER_PATTERN.test(identifier)) {
      res.status(404).json({ error: 'business_not_found' });
      return;
    }

    /*
      GT-292: the business resolves once, before any booking field or
      chat message is trusted, so an unknown business is the same 404
      on every POST path. Before this pass the chat path resolved the
      business only after the message checks, so an unknown business
      with an empty message list answered 400 instead of 404.
    */
    const identity = await loadBusinessIdentity(env, fetchFn, identifier);
    if (!identity) {
      res.status(404).json({ error: 'business_not_found' });
      return;
    }

    /*
      GT-291: structured booking capture. Runs after the throttle and
      the business resolution above, so its 404 and 429 behavior is
      the chat behavior. The fields validate in form order, then the
      row is written. Any other action value falls through to chat,
      unchanged.
    */
    if (record.action === 'booking') {
      if (
        checkThrottle(bookingBusinessHits, identity.id, now(), BOOKING_BUSINESS_MAX) ||
        (await checkDurableThrottle(env, fetchFn, 'desk-booking-business', identity.id, BOOKING_BUSINESS_MAX)) === true
      ) {
        res.status(429).json({ error: 'rate_limited' });
        return;
      }
      const rawBooking = isPlainRecord(record.booking) ? record.booking : {};
      const name = readBookingField(rawBooking.name, 'name', true);
      if (!name.ok) {
        res.status(400).json({ error: 'invalid_booking', field: 'name' });
        return;
      }
      const contact = readBookingField(rawBooking.contact, 'contact', true);
      if (!contact.ok) {
        res.status(400).json({ error: 'invalid_booking', field: 'contact' });
        return;
      }
      const service = readBookingField(rawBooking.service, 'service', true);
      if (!service.ok) {
        res.status(400).json({ error: 'invalid_booking', field: 'service' });
        return;
      }
      const preferred = readBookingField(rawBooking.preferred, 'preferred', true);
      if (!preferred.ok) {
        res.status(400).json({ error: 'invalid_booking', field: 'preferred' });
        return;
      }
      const partySize = validatePartySize(rawBooking.partySize);
      if (!partySize.ok) {
        res.status(400).json({ error: 'invalid_booking', field: 'partySize' });
        return;
      }
      const notes = readBookingField(rawBooking.notes, 'notes', false);
      if (!notes.ok) {
        res.status(400).json({ error: 'invalid_booking', field: 'notes' });
        return;
      }
      const written = await createDeskBooking(env, fetchFn, {
        businessId: identity.id,
        name: name.value,
        contact: contact.value,
        service: service.value,
        preferred: preferred.value,
        partySize: partySize.value,
        notes: notes.value || undefined,
      });
      if (!written) {
        res.status(502).json({ error: 'booking_unavailable' });
        return;
      }
      res.status(200).json({ ok: true });
      return;
    }

    /*
      GT-292: strict message structure for the chat path. Wrong
      types, unknown roles, and single messages beyond the raw cap
      are a 400; a missing or empty list keeps the no_messages shape.
    */
    const messagesCheck = validateMessagesPayload(record.messages);
    if (!messagesCheck.ok) {
      res
        .status(400)
        .json(
          messagesCheck.error === 'no_messages'
            ? { error: 'no_messages' }
            : { error: 'invalid_request', field: messagesCheck.field },
        );
      return;
    }

    const rawMessages = Array.isArray(record.messages) ? record.messages : [];
    const rawUserCount = rawMessages.filter(
      (item) =>
        item &&
        typeof item === 'object' &&
        (item as { role?: unknown }).role === 'user' &&
        typeof (item as { text?: unknown }).text === 'string',
    ).length;
    if (rawUserCount > SESSION_USER_CAP) {
      res.status(429).json({ reply: SESSION_FULL_REPLY[lang] });
      return;
    }

    const messages = sanitizeMessages(record.messages);
    if (messages.length === 0) {
      res.status(400).json({ error: 'no_messages' });
      return;
    }

    const result = await generateGroundedReply(messages, lang, {
      env,
      fetchFn,
      now,
      businessId: identity.id,
      businessName: identity.name,
    });
    /*
      GT-335 F-24: one contract with the site widget. An upstream
      failure answers 200 with the friendly fallback, never a raw
      502 error body; only a missing key keeps its 503, exactly as
      /api/chat answers it.
    */
    if (!result.ok) {
      if (result.error === 'not_configured') {
        res.status(503).json({ error: result.error });
        return;
      }
      res.status(200).json({ reply: UPSTREAM_FALLBACK_REPLY[lang] });
      return;
    }
    res.status(200).json({ reply: result.reply });
  };
}

export default createDeskHandler();

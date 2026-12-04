/*
  GT-303: POST /api/pilot, the authenticated pilot confirmation write.

  The dashboard confirm flow used to persist pilot confirmation by
  writing businesses.pilot_confirmed_at directly from the browser
  (database/014). This endpoint is the server-side version of that
  confirmation: a signed-in owner confirms a plan for a business they
  own, and the server records the subscription, links an order row,
  and returns the saved subscription.

  Flow, in order:
  - POST only. Anything else is a 405.
  - The caller presents a Supabase user access token as a Bearer
    token. It is verified against the Supabase Auth user endpoint
    with the service role key; a missing, malformed, or rejected
    token is a 401 and nothing is written.
  - The body names a businessId and a plan, exactly "pilot" or
    "regular". Anything else is a 400.
  - The business must exist (404 when it does not) and belong to the
    verified user (403 when it belongs to someone else).
  - GT-316: the open-order idempotency check runs BEFORE any write
    (it used to run after the subscription upsert, so re-confirming
    an already-active business reset its subscription row back to
    "pilot_pending"). When an open order already exists for this
    business and plan, it is returned as-is and the subscription is
    not touched at all.
  - Otherwise the subscription is upserted on business_id with status
    "pilot_pending". When the subscriptions relation is not
    provisioned yet, the answer is an honest 503 with error
    "subscriptions_unavailable" instead of a generic failure; other
    upsert failures are a 502.
  - A linked order row is written with source "api-pilot", following
    the orders shape in database/008_orders.sql (the contact and
    business text columns are nullable, so they are null here: this
    endpoint confirms a plan for an existing business, it is not the
    public order intake). A failed order write is a 502 with error
    "order_write_failed".

  Configuration (Vercel project env, never committed):
    SUPABASE_URL or VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.

  GT-308: prices come from api/_businessFacts.ts (no literals in
  this file), the handler carries the same throttle pattern as
  /api/chat (in-memory per IP plus the durable 011 layer, fail
  open), a missing server configuration is a 503 rather than a
  401, and the confirm is idempotent: when an open order (status
  "new") already exists for this owner and plan from this
  endpoint, it is returned instead of inserting a duplicate.

  GT-316: the idempotency check now keys on the business, not only
  the owner (an owner with two businesses used to get the first
  business's open order back for the second). The orders table
  gains a business_id column in the audit-hardening migration
  (database/019_orders_business_id.sql, owner-applied); until that column exists
  live, every business-scoped step below detects the missing-column
  error and falls back to the GT-308 owner-keyed behavior, so this
  endpoint behaves exactly as before on an un-migrated database.
  The "subscriptions_unavailable" mapping is also narrowed: only a
  404 or an explicit relation-missing error (PostgREST PGRST205,
  Postgres 42P01) maps to it; any other upsert failure whose text
  merely mentions subscriptions is a plain 502.

  No em dash characters in this file.
*/

import {
  checkDurableThrottle,
  extractClientIp,
  fetchWithTimeout,
  pruneThrottleHits,
  SHEET_TIMEOUT_MS,
  type FetchLike,
} from './chat.js';
import {
  PILOT_DEPOSIT_PHP,
  PILOT_PRICE_PHP,
  REGULAR_PRICE_PHP,
} from './_businessFacts.js';
import { isPlainRecord } from './_validateCore.js';

declare const process: { env: Record<string, string | undefined> };

export const maxDuration = 30;

interface PilotRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface PilotResponse {
  status: (code: number) => PilotResponse;
  json: (body: unknown) => void;
}

export interface PilotEnv {
  SUPABASE_URL?: string | undefined;
  VITE_SUPABASE_URL?: string | undefined;
  SUPABASE_SERVICE_ROLE_KEY?: string | undefined;
}

export interface PilotHandlerDeps {
  env?: PilotEnv & Record<string, string | undefined>;
  fetchFn?: FetchLike;
  now?: () => number;
}

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === name) {
      return Array.isArray(value) ? value[0] : value;
    }
  }
  return undefined;
}

function readStringField(
  record: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = record[field];
  return typeof value === 'string' ? value : undefined;
}

/*
  GT-308: the /api/chat throttle pattern (see api/desk.ts for the
  same local mirror): 10 requests per minute per client IP in
  memory, with the durable shared layer behind it. Header-less
  requests get a unique per-request key, so they never share one
  bucket.
*/
const THROTTLE_WINDOW_MS = 60_000;
const THROTTLE_MAX = 10;
const PRUNE_THRESHOLD = 256;

const hits = new Map<string, number[]>();

let noIpCounter = 0;

function isThrottled(ip: string, now: number): boolean {
  if (hits.size > PRUNE_THRESHOLD) {
    pruneThrottleHits(hits, now);
  }
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < THROTTLE_WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > THROTTLE_MAX;
}

function bearerToken(headers: PilotRequest['headers']): string | null {
  const raw = headerValue(headers, 'authorization');
  if (!raw) return null;
  const match = /^Bearer\s+(\S+)\s*$/.exec(raw.trim());
  return match ? match[1] : null;
}

async function readJsonSafe(res: {
  json: () => Promise<unknown>;
}): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

function firstRow(data: unknown): Record<string, unknown> | null {
  if (Array.isArray(data)) {
    const first: unknown = data[0];
    return isPlainRecord(first) ? first : null;
  }
  return isPlainRecord(data) ? data : null;
}

/*
  GT-316: detect the PostgREST/Postgres "orders.business_id does
  not exist yet" failure, which is the signal that the
  audit-hardening migration (database/019_orders_business_id.sql) has not been
  applied to the live database yet. PostgREST reports a missing
  column as PGRST204 (schema cache) and Postgres itself as 42703
  (undefined_column); the message text names the column in both
  shapes, so all three signals are accepted, and nothing else is.
*/
function isMissingBusinessIdColumn(errorBody: unknown): boolean {
  const text = JSON.stringify(errorBody ?? '');
  return (
    text.includes('PGRST204') ||
    text.includes('42703') ||
    (text.includes('business_id') && text.includes('column'))
  );
}

export function createPilotHandler(deps: PilotHandlerDeps = {}) {
  const env = deps.env ?? process.env;
  const fetchFn: FetchLike = deps.fetchFn ?? (fetch as unknown as FetchLike);
  const now = deps.now ?? Date.now;

  return async function handler(req: PilotRequest, res: PilotResponse) {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'method_not_allowed' });
      return;
    }

    /*
      GT-308: throttle first, exactly as /api/chat does, so a
      throttled caller gets a 429 before any auth or write work.
      The durable layer fails open (011 not applied yet, or any
      error), leaving the in-memory decision as the only gate.
    */
    const clientIp = extractClientIp(req.headers);
    const throttleKey = clientIp ?? `no-ip:${now()}:${++noIpCounter}`;
    if (isThrottled(throttleKey, now())) {
      res.status(429).json({ error: 'rate_limited' });
      return;
    }
    if ((await checkDurableThrottle(env, fetchFn, 'pilot', clientIp ?? 'unknown')) === true) {
      res.status(429).json({ error: 'rate_limited' });
      return;
    }

    const token = bearerToken(req.headers);
    if (!token) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }

    const base = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
    const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY || '';
    if (!base || !serviceKey) {
      /* GT-308 (GT-307 nit n3): a missing server configuration is
         a server failure, not an authentication failure. */
      res.status(503).json({ error: 'server_not_configured' });
      return;
    }
    const serviceHeaders = {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
    };

    /* Verify the user token against the Supabase Auth endpoint. */
    let userId: string | null = null;
    try {
      const userRes = await fetchWithTimeout(
        `${base}/auth/v1/user`,
        {
          method: 'GET',
          headers: { apikey: serviceKey, Authorization: `Bearer ${token}` },
        },
        SHEET_TIMEOUT_MS,
        fetchFn,
      );
      if (userRes.ok) {
        const user = await readJsonSafe(userRes);
        const id = isPlainRecord(user) ? readStringField(user, 'id') : undefined;
        userId = id && id.trim() ? id : null;
      }
    } catch {
      userId = null;
    }
    if (!userId) {
      res.status(401).json({ error: 'unauthorized' });
      return;
    }

    let body: unknown = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = null;
      }
    }
    if (!isPlainRecord(body)) {
      res.status(400).json({ error: 'invalid_request', field: 'body' });
      return;
    }
    const businessId = readStringField(body, 'businessId')?.trim() ?? '';
    if (!businessId) {
      res.status(400).json({ error: 'invalid_request', field: 'businessId' });
      return;
    }
    const plan = readStringField(body, 'plan');
    if (plan !== 'pilot' && plan !== 'regular') {
      res.status(400).json({ error: 'invalid_request', field: 'plan' });
      return;
    }

    /* Ownership: the business must exist and belong to this user. */
    let businessRow: Record<string, unknown> | null = null;
    try {
      const businessRes = await fetchWithTimeout(
        `${base}/rest/v1/businesses?select=id,owner_id&id=eq.${encodeURIComponent(businessId)}`,
        { headers: serviceHeaders },
        SHEET_TIMEOUT_MS,
        fetchFn,
      );
      if (businessRes.ok) {
        businessRow = firstRow(await readJsonSafe(businessRes));
      }
    } catch {
      businessRow = null;
    }
    if (!businessRow) {
      res.status(404).json({ error: 'business_not_found' });
      return;
    }
    if (businessRow.owner_id !== userId) {
      res.status(403).json({ error: 'forbidden' });
      return;
    }

    const setupFee = plan === 'pilot' ? PILOT_PRICE_PHP : REGULAR_PRICE_PHP;

    /*
      GT-316: idempotency FIRST, before any write. GT-308 ran this
      check after the subscription upsert, so a repeat confirm of an
      already-active business rewrote its subscription row back to
      "pilot_pending" on the way to discovering the existing order.
      Now an existing open order returns immediately and the
      subscription is never touched.

      The check keys on the business (orders.business_id, added by
      database/019_orders_business_id.sql).
      Three shapes are handled:
      - Column present, business match: that order is the answer.
      - Column present, no business match: legacy rows written
        before the column existed carry business_id NULL; an open
        order owned by this user with a NULL business_id, this plan,
        and this source still counts (the GT-308 match, narrowed to
        rows that cannot belong to another business).
      - Column missing entirely (the migration is not applied yet):
        the business-scoped query fails with the missing-column
        error, and the check falls back to the exact GT-308
        owner-keyed query, so behavior is unchanged.
    */
    let businessIdColumnMissing = false;
    let existingOrder: Record<string, unknown> | null = null;
    const orderSelect = 'select=id,owner_id,business_id,plan,status,source';
    try {
      const existingRes = await fetchWithTimeout(
        `${base}/rest/v1/orders?${orderSelect}` +
          `&business_id=eq.${encodeURIComponent(businessId)}` +
          `&source=eq.api-pilot&plan=eq.${plan}&status=eq.new&limit=1`,
        { headers: serviceHeaders },
        SHEET_TIMEOUT_MS,
        fetchFn,
      );
      if (existingRes.ok) {
        existingOrder = firstRow(await readJsonSafe(existingRes));
      } else if (isMissingBusinessIdColumn(await readJsonSafe(existingRes))) {
        businessIdColumnMissing = true;
      }
    } catch {
      existingOrder = null;
    }
    if (!existingOrder && !businessIdColumnMissing) {
      try {
        const legacyRes = await fetchWithTimeout(
          `${base}/rest/v1/orders?${orderSelect}` +
            `&owner_id=eq.${encodeURIComponent(userId)}` +
            `&business_id=is.null&source=eq.api-pilot&plan=eq.${plan}&status=eq.new&limit=1`,
          { headers: serviceHeaders },
          SHEET_TIMEOUT_MS,
          fetchFn,
        );
        if (legacyRes.ok) {
          existingOrder = firstRow(await readJsonSafe(legacyRes));
        }
      } catch {
        existingOrder = null;
      }
    }
    if (!existingOrder && businessIdColumnMissing) {
      try {
        const legacyRes = await fetchWithTimeout(
          `${base}/rest/v1/orders?select=id,owner_id,plan,status,source` +
            `&owner_id=eq.${encodeURIComponent(userId)}` +
            `&source=eq.api-pilot&plan=eq.${plan}&status=eq.new&limit=1`,
          { headers: serviceHeaders },
          SHEET_TIMEOUT_MS,
          fetchFn,
        );
        if (legacyRes.ok) {
          existingOrder = firstRow(await readJsonSafe(legacyRes));
        }
      } catch {
        existingOrder = null;
      }
    }
    if (existingOrder) {
      /*
        Nothing was written on this path, so there is no fresh
        subscription row to return; the client contract
        (src/lib/pilotConfirm.ts) reads only ok and the order.
      */
      res.status(200).json({ ok: true, subscription: null, order: existingOrder });
      return;
    }

    /* Upsert the subscription on business_id. */
    let subscription: Record<string, unknown> | null = null;
    let upsertStatus = 0;
    let upsertBody: unknown = null;
    let upsertOk = false;
    try {
      const upsertRes = await fetchWithTimeout(
        `${base}/rest/v1/subscriptions?on_conflict=business_id`,
        {
          method: 'POST',
          headers: {
            ...serviceHeaders,
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates,return=representation',
          },
          body: JSON.stringify({
            business_id: businessId,
            plan,
            status: 'pilot_pending',
            setup_fee_php: setupFee,
            pilot_confirmed_at: new Date(now()).toISOString(),
          }),
        },
        SHEET_TIMEOUT_MS,
        fetchFn,
      );
      upsertOk = upsertRes.ok;
      upsertStatus = upsertRes.status ?? 0;
      upsertBody = await readJsonSafe(upsertRes);
      if (upsertOk) subscription = firstRow(upsertBody);
    } catch {
      upsertOk = false;
    }
    if (!upsertOk) {
      /*
        GT-316: narrowed from the GT-303 mapping. The old check also
        treated ANY error whose text mentioned "subscriptions" as a
        missing relation, so a unique-violation or permission error
        on an existing table was misreported as "not provisioned".
        Only a 404 or an explicit relation-missing code (PostgREST
        PGRST205, Postgres 42P01) means the table is not there.
      */
      const bodyText = JSON.stringify(upsertBody ?? '');
      const relationUnavailable =
        upsertStatus === 404 ||
        bodyText.includes('PGRST205') ||
        bodyText.includes('42P01');
      if (relationUnavailable) {
        res.status(503).json({
          error: 'subscriptions_unavailable',
          message:
            'The pilot store is not provisioned yet, so this confirmation cannot be saved right now. Please try again once the subscriptions table has been set up.',
        });
        return;
      }
      res.status(502).json({ error: 'subscription_write_failed' });
      return;
    }

    /*
      GT-316: the insert carries business_id so the order is linked
      to the business it confirms (the dedupe above keys on it).
      When the column does not exist yet (migration not applied) the
      first attempt fails with the missing-column error and the
      insert retries in the exact pre-column shape, so an
      un-migrated database still confirms fine.
    */
    const insertOrder = async (
      withBusinessId: boolean,
    ): Promise<{ ok: boolean; body: unknown }> => {
      const orderRes = await fetchWithTimeout(
        `${base}/rest/v1/orders`,
        {
          method: 'POST',
          headers: {
            ...serviceHeaders,
            'Content-Type': 'application/json',
            Prefer: 'return=representation',
          },
          body: JSON.stringify({
            owner_id: userId,
            ...(withBusinessId ? { business_id: businessId } : {}),
            contact_name: null,
            mobile: null,
            business_name: null,
            business_type: null,
            plan,
            plan_price: setupFee,
            deposit_due: plan === 'pilot' ? PILOT_DEPOSIT_PHP : null,
            status: 'new',
            source: 'api-pilot',
          }),
        },
        SHEET_TIMEOUT_MS,
        fetchFn,
      );
      return { ok: orderRes.ok, body: await readJsonSafe(orderRes) };
    };
    let orderOk = false;
    let order: Record<string, unknown> | null = null;
    try {
      const first = await insertOrder(!businessIdColumnMissing);
      if (first.ok) {
        orderOk = true;
        order = firstRow(first.body);
      } else if (!businessIdColumnMissing && isMissingBusinessIdColumn(first.body)) {
        businessIdColumnMissing = true;
        const retry = await insertOrder(false);
        if (retry.ok) {
          orderOk = true;
          order = firstRow(retry.body);
        }
      }
    } catch {
      orderOk = false;
    }
    if (!orderOk) {
      res.status(502).json({ error: 'order_write_failed' });
      return;
    }

    /*
      Operator notification: no notification webhook env var exists
      in this codebase (a search of process.env usage across api/
      finds none), and none is invented here, so this step is an
      explicit no-op. When an operator webhook is added to the
      codebase for real, it belongs here as a best-effort call that
      never fails the request.
    */

    res.status(200).json({ ok: true, subscription, order });
  };
}

export default createPilotHandler();

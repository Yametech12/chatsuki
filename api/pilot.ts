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
  - The subscription is upserted on business_id with status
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

  No em dash characters in this file.
*/

import { fetchWithTimeout, SHEET_TIMEOUT_MS, type FetchLike } from './chat.js';
import { isPlainRecord } from './validate-core.js';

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

export function createPilotHandler(deps: PilotHandlerDeps = {}) {
  const env = deps.env ?? process.env;
  const fetchFn: FetchLike = deps.fetchFn ?? (fetch as unknown as FetchLike);
  const now = deps.now ?? Date.now;

  return async function handler(req: PilotRequest, res: PilotResponse) {
    if (req.method !== 'POST') {
      res.status(405).json({ error: 'method_not_allowed' });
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
      res.status(401).json({ error: 'unauthorized' });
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

    const setupFee = plan === 'pilot' ? 5500 : 12000;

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
      const bodyText = JSON.stringify(upsertBody ?? '');
      const relationUnavailable =
        upsertStatus === 404 ||
        bodyText.includes('subscriptions') ||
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

    /* Insert the linked order row (database/008_orders.sql shape). */
    let orderOk = false;
    try {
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
            contact_name: null,
            mobile: null,
            business_name: null,
            business_type: null,
            plan,
            plan_price: setupFee,
            deposit_due: plan === 'pilot' ? 2750 : null,
            status: 'new',
            source: 'api-pilot',
          }),
        },
        SHEET_TIMEOUT_MS,
        fetchFn,
      );
      orderOk = orderRes.ok;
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

    res.status(200).json({ ok: true, subscription });
  };
}

export default createPilotHandler();

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { FetchLike } from './chat';
import { createPilotHandler } from './pilot';

/*
  GT-303: POST /api/pilot. Everything runs on a mock fetch routed by
  URL: the Supabase Auth user check, the businesses ownership read,
  the subscriptions upsert, and the orders insert. The tests prove
  the auth and ownership gates write nothing, the happy path writes
  exactly the specified rows, and a missing subscriptions relation
  is an honest 503.

  GT-316: the idempotency check runs before any write and keys on
  the business (orders.business_id), with the pre-column fallbacks
  covered below; the subscriptions_unavailable mapping is narrowed
  to genuine relation-missing errors.
*/

const ENV = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
};

const USER_ID = 'user-1';
const BUSINESS_ID = 'biz-1';

interface RecordedCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: Record<string, unknown> | null;
}

interface MockRes {
  code: number;
  body: unknown;
  status: (code: number) => MockRes;
  json: (body: unknown) => void;
}

function makeRes(): MockRes {
  const res: MockRes = {
    code: 0,
    body: undefined,
    status(code: number) {
      res.code = code;
      return res;
    },
    json(body: unknown) {
      res.body = body;
    },
  };
  return res;
}

function makeFetch(
  calls: RecordedCall[],
  opts: {
    ownerId?: string;
    subscriptionsError?: { status: number; body: unknown };
    existingOrder?: Record<string, unknown> | null;
  } = {},
): FetchLike {
  return async (url, init) => {
    const method = init?.method ?? 'GET';
    calls.push({
      url,
      method,
      headers: init?.headers ?? {},
      body: init?.body ? (JSON.parse(init.body) as Record<string, unknown>) : null,
    });
    if (url.includes('/auth/v1/user')) {
      return { ok: true, status: 200, json: async () => ({ id: USER_ID }) };
    }
    if (url.includes('/rest/v1/businesses')) {
      return {
        ok: true,
        status: 200,
        json: async () => [{ id: BUSINESS_ID, owner_id: opts.ownerId ?? USER_ID }],
      };
    }
    if (url.includes('/rest/v1/subscriptions')) {
      const subscriptionsError = opts.subscriptionsError;
      if (subscriptionsError) {
        return {
          ok: false,
          status: subscriptionsError.status,
          json: async () => subscriptionsError.body,
        };
      }
      return {
        ok: true,
        status: 201,
        json: async () => [
          { business_id: BUSINESS_ID, plan: 'pilot', status: 'pilot_pending' },
        ],
      };
    }
    if (url.includes('/rest/v1/orders')) {
      /* GT-308: the idempotency check is a GET; inserts are POSTs. */
      if (method === 'GET') {
        return {
          ok: true,
          status: 200,
          json: async () => (opts.existingOrder ? [opts.existingOrder] : []),
        };
      }
      return { ok: true, status: 201, json: async () => [{ id: 'order-1' }] };
    }
    return { ok: false, status: 404, json: async () => null };
  };
}

function writeCalls(calls: RecordedCall[]): RecordedCall[] {
  return calls.filter(
    (call) =>
      call.method === 'POST' &&
      (call.url.includes('/rest/v1/subscriptions') || call.url.includes('/rest/v1/orders')),
  );
}

/*
  GT-316: wrap a base mock fetch with a URL/method/body interceptor.
  The wrapper records every call itself (the base gets a throwaway
  record list), and a non-null interceptor result short-circuits the
  base. Used for the orders.business_id shapes the flat makeFetch
  router cannot express.
*/
function wrapFetch(
  calls: RecordedCall[],
  base: FetchLike,
  intercept: (
    url: string,
    method: string,
    body: Record<string, unknown> | null,
  ) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> } | null>,
): FetchLike {
  return async (url, init) => {
    const method = init?.method ?? 'GET';
    const body = init?.body
      ? (JSON.parse(init.body) as Record<string, unknown>)
      : null;
    calls.push({ url, method, headers: init?.headers ?? {}, body });
    const hit = await intercept(url, method, body);
    if (hit) return hit;
    return base(url, init);
  };
}

const MISSING_BUSINESS_ID_BODY = {
  code: 'PGRST204',
  message: "Could not find the 'business_id' column of 'orders' in the schema cache",
};

async function postPilot(
  handler: ReturnType<typeof createPilotHandler>,
  headers: Record<string, string>,
  body: unknown,
): Promise<MockRes> {
  const res = makeRes();
  await handler({ method: 'POST', headers, body }, res);
  return res;
}

const AUTH = { authorization: 'Bearer user-token-123' };

describe('createPilotHandler', () => {
  it('returns 401 with no Authorization header and performs no writes', async () => {
    const calls: RecordedCall[] = [];
    const handler = createPilotHandler({ env: ENV, fetchFn: makeFetch(calls) });
    const res = await postPilot(handler, {}, { businessId: BUSINESS_ID, plan: 'pilot' });
    assert.equal(res.code, 401);
    /* GT-308: the throttle runs first, so the only call allowed
       before the 401 is the durable rate-limit probe; the Auth
       user check must not run and nothing may be written. */
    assert.equal(calls.some((call) => call.url.includes('/auth/v1/user')), false);
    assert.equal(writeCalls(calls).length, 0);

    const malformed = await postPilot(
      handler,
      { authorization: 'Token abc' },
      { businessId: BUSINESS_ID, plan: 'pilot' },
    );
    assert.equal(malformed.code, 401);
    assert.equal(calls.some((call) => call.url.includes('/auth/v1/user')), false);
    assert.equal(writeCalls(calls).length, 0);
  });

  it('returns 403 when the business is owned by someone else and performs no writes', async () => {
    const calls: RecordedCall[] = [];
    const handler = createPilotHandler({
      env: ENV,
      fetchFn: makeFetch(calls, { ownerId: 'someone-else' }),
    });
    const res = await postPilot(handler, AUTH, { businessId: BUSINESS_ID, plan: 'pilot' });
    assert.equal(res.code, 403);
    assert.equal(writeCalls(calls).length, 0);
  });

  it('happy path upserts the subscription and inserts the linked order', async () => {
    const calls: RecordedCall[] = [];
    const handler = createPilotHandler({ env: ENV, fetchFn: makeFetch(calls) });
    const res = await postPilot(handler, AUTH, { businessId: BUSINESS_ID, plan: 'pilot' });
    assert.equal(res.code, 200);
    const payload = res.body as { ok?: boolean; subscription?: unknown };
    assert.equal(payload.ok, true);
    assert.deepEqual(payload.subscription, {
      business_id: BUSINESS_ID,
      plan: 'pilot',
      status: 'pilot_pending',
    });

    const upsert = calls.find((call) => call.url.includes('/rest/v1/subscriptions'));
    assert.ok(upsert);
    assert.ok(upsert.url.includes('on_conflict=business_id'));
    assert.equal(upsert.method, 'POST');
    assert.equal(upsert.headers.Prefer, 'resolution=merge-duplicates,return=representation');
    assert.equal(upsert.body?.business_id, BUSINESS_ID);
    assert.equal(upsert.body?.plan, 'pilot');
    assert.equal(upsert.body?.status, 'pilot_pending');
    assert.equal(upsert.body?.setup_fee_php, 5500);
    assert.equal(typeof upsert.body?.pilot_confirmed_at, 'string');
    assert.ok(String(upsert.body?.pilot_confirmed_at).length > 0);

    const order = calls.find(
      (call) => call.url.includes('/rest/v1/orders') && call.method === 'POST',
    );
    assert.ok(order);
    assert.equal(order.body?.owner_id, USER_ID);
    /* GT-316: the insert links the order to its business. */
    assert.equal(order.body?.business_id, BUSINESS_ID);
    assert.equal(order.body?.plan, 'pilot');
    assert.equal(order.body?.plan_price, 5500);
    assert.equal(order.body?.deposit_due, 2750);
    assert.equal(order.body?.status, 'new');
    assert.equal(order.body?.source, 'api-pilot');
  });

  it('returns 503 subscriptions_unavailable when the subscriptions relation is missing', async () => {
    const calls: RecordedCall[] = [];
    const handler = createPilotHandler({
      env: ENV,
      fetchFn: makeFetch(calls, {
        subscriptionsError: {
          status: 404,
          body: {
            code: 'PGRST205',
            message: "Could not find the table 'public.subscriptions' in the schema cache",
          },
        },
      }),
    });
    const res = await postPilot(handler, AUTH, { businessId: BUSINESS_ID, plan: 'pilot' });
    assert.equal(res.code, 503);
    const payload = res.body as { error?: string; message?: string };
    assert.equal(payload.error, 'subscriptions_unavailable');
    assert.ok(payload.message && payload.message.length > 0);
    /* The order insert must not run when the subscription failed.
       (GT-316: the idempotency GET on orders runs before the upsert
       by design; only POSTs count as writes here.) */
    assert.equal(
      calls.some(
        (call) => call.url.includes('/rest/v1/orders') && call.method === 'POST',
      ),
      false,
    );
  });

  it('GT-316: a repeat confirm returns the existing open order and writes nothing', async () => {
    const calls: RecordedCall[] = [];
    const handler = createPilotHandler({
      env: ENV,
      fetchFn: makeFetch(calls, {
        existingOrder: {
          id: 'order-9',
          owner_id: USER_ID,
          business_id: BUSINESS_ID,
          plan: 'pilot',
          status: 'new',
          source: 'api-pilot',
        },
      }),
    });
    const res = await postPilot(handler, AUTH, { businessId: BUSINESS_ID, plan: 'pilot' });
    assert.equal(res.code, 200);
    const payload = res.body as {
      ok?: boolean;
      subscription?: unknown;
      order?: { id?: string };
    };
    assert.equal(payload.ok, true);
    assert.equal(payload.order?.id, 'order-9');
    assert.equal(payload.subscription, null);
    /* GT-316 regression guard: the check runs BEFORE the upsert, so
       a repeat confirm of an already-active business must not reset
       its subscription to pilot_pending. No writes at all. */
    assert.equal(writeCalls(calls).length, 0);
  });

  it('GT-316: an owner with two businesses gets the second business its own order', async () => {
    const calls: RecordedCall[] = [];
    const fetchFn = wrapFetch(calls, makeFetch([]), async (url, method) => {
      if (url.includes('/rest/v1/orders') && method === 'GET') {
        if (url.includes('business_id=eq.biz-2')) {
          return { ok: true, status: 200, json: async () => [] };
        }
        if (url.includes('business_id=is.null')) {
          return { ok: true, status: 200, json: async () => [] };
        }
        if (!url.includes('business_id')) {
          /* The trap: a purely owner-keyed lookup (the pre-GT-316
             shape) would find the FIRST business's open order here
             and wrongly return it for biz-2. */
          return {
            ok: true,
            status: 200,
            json: async () => [
              {
                id: 'order-biz-1',
                owner_id: USER_ID,
                business_id: 'biz-1',
                plan: 'pilot',
                status: 'new',
                source: 'api-pilot',
              },
            ],
          };
        }
      }
      return null;
    });
    const handler = createPilotHandler({ env: ENV, fetchFn });
    const res = await postPilot(handler, AUTH, { businessId: 'biz-2', plan: 'pilot' });
    assert.equal(res.code, 200);
    const payload = res.body as { order?: { id?: string } };
    assert.equal(payload.order?.id, 'order-1');
    const insert = calls.find(
      (call) => call.url.includes('/rest/v1/orders') && call.method === 'POST',
    );
    assert.ok(insert);
    assert.equal(insert.body?.business_id, 'biz-2');
  });

  it('GT-316: a legacy open order with business_id NULL still dedupes', async () => {
    const calls: RecordedCall[] = [];
    const fetchFn = wrapFetch(calls, makeFetch([]), async (url, method) => {
      if (url.includes('/rest/v1/orders') && method === 'GET') {
        if (url.includes('business_id=eq.')) {
          return { ok: true, status: 200, json: async () => [] };
        }
        if (url.includes('business_id=is.null')) {
          return {
            ok: true,
            status: 200,
            json: async () => [
              {
                id: 'order-legacy',
                owner_id: USER_ID,
                business_id: null,
                plan: 'pilot',
                status: 'new',
                source: 'api-pilot',
              },
            ],
          };
        }
      }
      return null;
    });
    const handler = createPilotHandler({ env: ENV, fetchFn });
    const res = await postPilot(handler, AUTH, { businessId: BUSINESS_ID, plan: 'pilot' });
    assert.equal(res.code, 200);
    const payload = res.body as { order?: { id?: string } };
    assert.equal(payload.order?.id, 'order-legacy');
    assert.equal(writeCalls(calls).length, 0);
  });

  it('GT-316: without the business_id column, dedupe falls back to the owner-keyed match', async () => {
    const calls: RecordedCall[] = [];
    const legacy = {
      id: 'order-old',
      owner_id: USER_ID,
      plan: 'pilot',
      status: 'new',
      source: 'api-pilot',
    };
    const fetchFn = wrapFetch(
      calls,
      makeFetch([], { existingOrder: legacy }),
      async (url, method) => {
        if (
          url.includes('/rest/v1/orders') &&
          method === 'GET' &&
          url.includes('business_id')
        ) {
          return { ok: false, status: 400, json: async () => MISSING_BUSINESS_ID_BODY };
        }
        return null;
      },
    );
    const handler = createPilotHandler({ env: ENV, fetchFn });
    const res = await postPilot(handler, AUTH, { businessId: BUSINESS_ID, plan: 'pilot' });
    assert.equal(res.code, 200);
    const payload = res.body as { order?: { id?: string } };
    assert.equal(payload.order?.id, 'order-old');
    assert.equal(writeCalls(calls).length, 0);
  });

  it('GT-316: when the missing column surfaces only at insert time, the insert retries in the pre-column shape', async () => {
    /* The dedupe reads succeed here (empty results), so the handler
       learns about the missing column from the insert itself and
       must retry without business_id. (When the dedupe read hits
       the error first, the flag carries over and the first insert
       already goes out in the pre-column shape; that path is the
       fallback test above.) */
    const calls: RecordedCall[] = [];
    const fetchFn = wrapFetch(calls, makeFetch([]), async (url, method, body) => {
      if (
        url.includes('/rest/v1/orders') &&
        method === 'POST' &&
        body &&
        'business_id' in body
      ) {
        return { ok: false, status: 400, json: async () => MISSING_BUSINESS_ID_BODY };
      }
      return null;
    });
    const handler = createPilotHandler({ env: ENV, fetchFn });
    const res = await postPilot(handler, AUTH, { businessId: BUSINESS_ID, plan: 'pilot' });
    assert.equal(res.code, 200);
    const posts = calls.filter(
      (call) => call.url.includes('/rest/v1/orders') && call.method === 'POST',
    );
    assert.equal(posts.length, 2);
    assert.equal(posts[0].body?.business_id, BUSINESS_ID);
    assert.equal(posts[1].body && 'business_id' in posts[1].body, false);
    const payload = res.body as { order?: { id?: string } };
    assert.equal(payload.order?.id, 'order-1');
  });

  it('GT-316: a non-relation upsert failure mentioning subscriptions is a 502, not a 503', async () => {
    const calls: RecordedCall[] = [];
    const handler = createPilotHandler({
      env: ENV,
      fetchFn: makeFetch(calls, {
        subscriptionsError: {
          status: 500,
          body: {
            code: '23505',
            message: 'duplicate key value violates unique constraint "subscriptions_pkey"',
          },
        },
      }),
    });
    const res = await postPilot(handler, AUTH, { businessId: BUSINESS_ID, plan: 'pilot' });
    assert.equal(res.code, 502);
    const payload = res.body as { error?: string };
    assert.equal(payload.error, 'subscription_write_failed');
  });

  it('GT-316: a 42P01 upsert error still maps to subscriptions_unavailable', async () => {
    const calls: RecordedCall[] = [];
    const handler = createPilotHandler({
      env: ENV,
      fetchFn: makeFetch(calls, {
        subscriptionsError: {
          status: 400,
          body: {
            code: '42P01',
            message: 'relation "public.subscriptions" does not exist',
          },
        },
      }),
    });
    const res = await postPilot(handler, AUTH, { businessId: BUSINESS_ID, plan: 'pilot' });
    assert.equal(res.code, 503);
    const payload = res.body as { error?: string };
    assert.equal(payload.error, 'subscriptions_unavailable');
  });

  it('GT-308: the eleventh request from one IP inside a minute is a 429', async () => {
    const calls: RecordedCall[] = [];
    const handler = createPilotHandler({ env: ENV, fetchFn: makeFetch(calls) });
    const headers = { ...AUTH, 'x-vercel-forwarded-for': '198.51.100.23' };
    let lastCode = 0;
    for (let i = 0; i < 11; i += 1) {
      const res = await postPilot(handler, headers, {
        businessId: BUSINESS_ID,
        plan: 'pilot',
      });
      lastCode = res.code;
      if (i < 10) assert.equal(res.code, 200);
    }
    assert.equal(lastCode, 429);
  });

  it('rejects non-POST methods with 405 and invalid plans with 400', async () => {
    const calls: RecordedCall[] = [];
    const handler = createPilotHandler({ env: ENV, fetchFn: makeFetch(calls) });
    const getRes = makeRes();
    await handler({ method: 'GET', headers: AUTH, body: {} }, getRes);
    assert.equal(getRes.code, 405);

    const badPlan = await postPilot(handler, AUTH, {
      businessId: BUSINESS_ID,
      plan: 'enterprise',
    });
    assert.equal(badPlan.code, 400);
    assert.equal(writeCalls(calls).length, 0);
  });
});

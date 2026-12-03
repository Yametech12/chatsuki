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
    // The order insert must not run when the subscription failed.
    assert.equal(calls.some((call) => call.url.includes('/rest/v1/orders')), false);
  });

  it('GT-308: a repeat confirm returns the existing open order without inserting', async () => {
    const calls: RecordedCall[] = [];
    const handler = createPilotHandler({
      env: ENV,
      fetchFn: makeFetch(calls, {
        existingOrder: {
          id: 'order-9',
          owner_id: USER_ID,
          plan: 'pilot',
          status: 'new',
          source: 'api-pilot',
        },
      }),
    });
    const res = await postPilot(handler, AUTH, { businessId: BUSINESS_ID, plan: 'pilot' });
    assert.equal(res.code, 200);
    const payload = res.body as { ok?: boolean; order?: { id?: string } };
    assert.equal(payload.ok, true);
    assert.equal(payload.order?.id, 'order-9');
    /* The subscription upsert still runs (it is idempotent on
       business_id); the order insert must not. */
    assert.equal(
      calls.some(
        (call) => call.url.includes('/rest/v1/orders') && call.method === 'POST',
      ),
      false,
    );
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

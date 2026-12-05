import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { FetchLike } from './chat';
import { createAgentHandler, hashAgentKey } from './_agentCore';

/*
  GT-324: the Chatsuki Agent API. One key per client business; the
  key's business is the only business the key can ever see. These
  tests pin the auth contract (missing, unknown, and revoked keys
  are all the same 401), the scoping contract (business A's key
  never receives business B rows on any surface, REST or MCP), the
  booking write contract (the key's business is stamped even when
  the body names another, and a disagreeing body is rejected), and
  the MCP contract (no key, no tools).
*/

const ENV = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
};

const BUSINESS_A = 'aaaaaaaa-1111-4000-8000-000000000001';
const BUSINESS_B = 'bbbbbbbb-2222-4000-8000-000000000002';

const KEY_A_ID = 'key-a-id';
const KEY_B_ID = 'key-b-id';
const KEY_REVOKED_ID = 'key-revoked-id';
const KEY_RL_ID = 'key-rl-id';

const RAW_KEY_A = 'ck-test-alpha-key-0000000000000001';
const RAW_KEY_B = 'ck-test-bravo-key-0000000000000002';
const RAW_KEY_REVOKED = 'ck-test-revoked-key-000000000003';
const RAW_KEY_RL = 'ck-test-ratelimit-key-0000000004';
const RAW_KEY_UNKNOWN = 'ck-test-unknown-key-000000000005';

interface KeyRow {
  id: string;
  business_id: string;
  label: string;
  revoked_at: string | null;
}

const KEY_ROWS: Record<string, KeyRow> = {
  [hashAgentKey(RAW_KEY_A)]: {
    id: KEY_A_ID,
    business_id: BUSINESS_A,
    label: 'Alpha agent',
    revoked_at: null,
  },
  [hashAgentKey(RAW_KEY_B)]: {
    id: KEY_B_ID,
    business_id: BUSINESS_B,
    label: 'Bravo agent',
    revoked_at: null,
  },
  [hashAgentKey(RAW_KEY_REVOKED)]: {
    id: KEY_REVOKED_ID,
    business_id: BUSINESS_A,
    label: 'Revoked agent',
    revoked_at: '2026-12-01T00:00:00.000Z',
  },
  [hashAgentKey(RAW_KEY_RL)]: {
    id: KEY_RL_ID,
    business_id: BUSINESS_A,
    label: 'Rate limit agent',
    revoked_at: null,
  },
};

const BUSINESSES: Record<string, Record<string, unknown>> = {
  [BUSINESS_A]: {
    id: BUSINESS_A,
    name: 'Kapehan A',
    timezone: 'Asia/Manila',
    opening_hours: { mon: '08:00-17:00' },
  },
  [BUSINESS_B]: {
    id: BUSINESS_B,
    name: 'Kapehan B',
    timezone: 'Asia/Manila',
    opening_hours: { mon: '09:00-18:00' },
  },
};

const BOOKINGS: Array<Record<string, unknown>> = [
  {
    id: 'booking-a1',
    business_id: BUSINESS_A,
    service_name: 'A Haircut',
    customer_name: 'Ana A',
    scheduled_for: '2999-01-01T02:00:00.000Z',
    status: 'pending',
    source: 'desk',
  },
  {
    id: 'booking-b1',
    business_id: BUSINESS_B,
    service_name: 'B Secret Service',
    customer_name: 'Ben B',
    scheduled_for: '2999-01-02T02:00:00.000Z',
    status: 'confirmed',
    source: 'desk',
  },
];

const ORDERS: Array<Record<string, unknown>> = [
  {
    id: 'order-a1',
    business_id: BUSINESS_A,
    contact_name: 'Ana A',
    plan: 'pilot',
    status: 'new',
  },
  {
    id: 'order-b1',
    business_id: BUSINESS_B,
    contact_name: 'Ben B',
    plan: 'B Plan',
    status: 'new',
  },
];

const LEADS: Array<Record<string, unknown>> = [
  {
    id: 'lead-a1',
    business_id: BUSINESS_A,
    name: 'Lead A Person',
    status: 'new',
  },
  {
    id: 'lead-b1',
    business_id: BUSINESS_B,
    name: 'B Lead Person',
    status: 'new',
  },
];

interface BookingPost {
  body: Record<string, unknown>;
}

interface AuditPost {
  body: Record<string, unknown>;
}

function rowsForBusiness(
  rows: Array<Record<string, unknown>>,
  url: string,
): Array<Record<string, unknown>> {
  const match = url.match(/business_id=eq\.([^&]+)/);
  const businessId = match ? decodeURIComponent(match[1]) : '';
  return rows.filter((row) => row.business_id === businessId);
}

function makeFetch(
  bookingPosts: BookingPost[],
  auditPosts: AuditPost[],
): FetchLike {
  return async (url, init) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    if (url.includes('/rest/v1/agent_api_keys')) {
      if (method === 'PATCH') {
        return { ok: true, status: 204, json: async () => null };
      }
      const hashMatch = url.match(/key_hash=eq\.([0-9a-f]+)/);
      const row = hashMatch ? KEY_ROWS[hashMatch[1]] : undefined;
      return {
        ok: true,
        status: 200,
        json: async () =>
          row
            ? [
                {
                  id: row.id,
                  business_id: row.business_id,
                  key_hash: hashMatch![1],
                  label: row.label,
                  revoked_at: row.revoked_at,
                },
              ]
            : [],
      };
    }
    if (url.includes('/rest/v1/agent_api_audit')) {
      auditPosts.push({
        body: JSON.parse(init?.body ?? '{}') as Record<string, unknown>,
      });
      return { ok: true, status: 201, json: async () => null };
    }
    if (url.includes('/rest/v1/businesses')) {
      const idMatch = url.match(/id=eq\.([^&]+)/);
      const id = idMatch ? decodeURIComponent(idMatch[1]) : '';
      const business = BUSINESSES[id];
      return {
        ok: true,
        status: 200,
        json: async () => (business ? [business] : []),
      };
    }
    if (url.includes('/rest/v1/bookings')) {
      if (method === 'POST') {
        const body = JSON.parse(init?.body ?? '{}') as Record<string, unknown>;
        bookingPosts.push({ body });
        return {
          ok: true,
          status: 201,
          json: async () => [{ id: 'booking-new-id', ...body }],
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => rowsForBusiness(BOOKINGS, url),
      };
    }
    if (url.includes('/rest/v1/orders')) {
      return {
        ok: true,
        status: 200,
        json: async () => rowsForBusiness(ORDERS, url),
      };
    }
    if (url.includes('/rest/v1/leads')) {
      return {
        ok: true,
        status: 200,
        json: async () => rowsForBusiness(LEADS, url),
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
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

function makeHandler(bookingPosts: BookingPost[] = [], auditPosts: AuditPost[] = []) {
  return createAgentHandler({
    env: ENV,
    fetchFn: makeFetch(bookingPosts, auditPosts),
  });
}

async function call(
  handler: ReturnType<typeof makeHandler>,
  options: {
    method: string;
    path: string;
    key?: string;
    headers?: Record<string, string>;
    body?: unknown;
  },
): Promise<MockRes> {
  const res = makeRes();
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.key !== undefined) {
    headers.authorization = `Bearer ${options.key}`;
  }
  await handler(
    {
      method: options.method,
      headers,
      url: `https://chatsuki.example${options.path}`,
      body: options.body,
    },
    res,
  );
  return res;
}

describe('agent key auth', () => {
  it('hashes keys with SHA-256 hex', () => {
    assert.equal(
      hashAgentKey(''),
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });

  it('rejects a missing key with 401', async () => {
    const res = await call(makeHandler(), {
      method: 'GET',
      path: '/api/agent/bookings',
    });
    assert.equal(res.code, 401);
    assert.deepEqual(res.body, { error: 'unauthorized' });
  });

  it('rejects an unknown key with 401', async () => {
    const res = await call(makeHandler(), {
      method: 'GET',
      path: '/api/agent/bookings',
      key: RAW_KEY_UNKNOWN,
    });
    assert.equal(res.code, 401);
  });

  it('rejects a revoked key with 401', async () => {
    const res = await call(makeHandler(), {
      method: 'GET',
      path: '/api/agent/bookings',
      key: RAW_KEY_REVOKED,
    });
    assert.equal(res.code, 401);
  });

  it('rejects a malformed Authorization header with 401', async () => {
    const res = await call(makeHandler(), {
      method: 'GET',
      path: '/api/agent/bookings',
      headers: { authorization: RAW_KEY_A },
    });
    assert.equal(res.code, 401);
  });

  it('answers 401, not 404, for an unknown path without a key', async () => {
    const res = await call(makeHandler(), {
      method: 'GET',
      path: '/api/agent/whatever',
    });
    assert.equal(res.code, 401);
  });

  it('answers 404 for an unknown path with a valid key', async () => {
    const res = await call(makeHandler(), {
      method: 'GET',
      path: '/api/agent/whatever',
      key: RAW_KEY_A,
    });
    assert.equal(res.code, 404);
    assert.deepEqual(res.body, { error: 'not_found' });
  });

  it('writes an audit row for an authenticated call', async () => {
    const auditPosts: AuditPost[] = [];
    const res = await call(makeHandler([], auditPosts), {
      method: 'GET',
      path: '/api/agent/bookings',
      key: RAW_KEY_A,
    });
    assert.equal(res.code, 200);
    assert.equal(auditPosts.length, 1);
    assert.equal(auditPosts[0].body.key_id, KEY_A_ID);
    assert.equal(auditPosts[0].body.business_id, BUSINESS_A);
    assert.equal(auditPosts[0].body.endpoint, '/api/agent/bookings');
    assert.equal(auditPosts[0].body.status, 200);
  });

  it('rate limits a key past 60 requests in a minute', async () => {
    const handler = makeHandler();
    let lastCode = 0;
    for (let i = 0; i < 61; i += 1) {
      const res = await call(handler, {
        method: 'GET',
        path: '/api/agent/bookings',
        key: RAW_KEY_RL,
      });
      lastCode = res.code;
    }
    assert.equal(lastCode, 429);
  });
});

describe('business scoping', () => {
  it('lists only the key business bookings', async () => {
    const res = await call(makeHandler(), {
      method: 'GET',
      path: '/api/agent/bookings',
      key: RAW_KEY_A,
    });
    assert.equal(res.code, 200);
    const body = res.body as { bookings: Array<Record<string, unknown>> };
    assert.equal(body.bookings.length, 1);
    assert.equal(body.bookings[0].service_name, 'A Haircut');
    assert.ok(!JSON.stringify(body).includes('B Secret Service'));
  });

  it('lists only the key business orders', async () => {
    const res = await call(makeHandler(), {
      method: 'GET',
      path: '/api/agent/orders',
      key: RAW_KEY_A,
    });
    assert.equal(res.code, 200);
    const body = res.body as { orders: Array<Record<string, unknown>> };
    assert.equal(body.orders.length, 1);
    assert.equal(body.orders[0].id, 'order-a1');
    assert.ok(!JSON.stringify(body).includes('B Plan'));
  });

  it('lists only the key business leads', async () => {
    const res = await call(makeHandler(), {
      method: 'GET',
      path: '/api/agent/leads',
      key: RAW_KEY_A,
    });
    assert.equal(res.code, 200);
    const body = res.body as { leads: Array<Record<string, unknown>> };
    assert.equal(body.leads.length, 1);
    assert.equal(body.leads[0].name, 'Lead A Person');
    assert.ok(!JSON.stringify(body).includes('B Lead Person'));
  });

  it('returns availability from the key business hours and booked times', async () => {
    const res = await call(makeHandler(), {
      method: 'GET',
      path: '/api/agent/availability',
      key: RAW_KEY_A,
    });
    assert.equal(res.code, 200);
    const body = res.body as {
      business: { id: string; timezone: string };
      opening_hours: Record<string, string>;
      booked_times: Array<Record<string, unknown>>;
    };
    assert.equal(body.business.id, BUSINESS_A);
    assert.equal(body.opening_hours.mon, '08:00-17:00');
    assert.equal(body.booked_times.length, 1);
    assert.equal(body.booked_times[0].service_name, 'A Haircut');
    assert.ok(!JSON.stringify(body).includes('B Secret Service'));
  });

  it('rejects an invalid limit', async () => {
    const res = await call(makeHandler(), {
      method: 'GET',
      path: '/api/agent/bookings?limit=0',
      key: RAW_KEY_A,
    });
    assert.equal(res.code, 400);
  });
});

describe('booking creation', () => {
  it('rejects a booking whose body names another business', async () => {
    const bookingPosts: BookingPost[] = [];
    const res = await call(makeHandler(bookingPosts), {
      method: 'POST',
      path: '/api/agent/bookings',
      key: RAW_KEY_A,
      body: {
        name: 'Ana A',
        contact: '0917 000 0000',
        service: 'A Haircut',
        preferred: 'tomorrow morning',
        business_id: BUSINESS_B,
      },
    });
    assert.equal(res.code, 400);
    assert.deepEqual(res.body, { error: 'business_mismatch' });
    assert.equal(bookingPosts.length, 0);
  });

  it('creates a booking under the key business', async () => {
    const bookingPosts: BookingPost[] = [];
    const res = await call(makeHandler(bookingPosts), {
      method: 'POST',
      path: '/api/agent/bookings',
      key: RAW_KEY_A,
      body: {
        name: 'Ana A',
        contact: '0917 000 0000',
        service: 'A Haircut',
        preferred: 'tomorrow morning',
        partySize: 2,
      },
    });
    assert.equal(res.code, 201);
    const body = res.body as { ok: boolean; booking_id: string; status: string };
    assert.equal(body.ok, true);
    assert.equal(body.booking_id, 'booking-new-id');
    assert.equal(body.status, 'pending');
    assert.equal(bookingPosts.length, 1);
    assert.equal(bookingPosts[0].body.business_id, BUSINESS_A);
    assert.equal(bookingPosts[0].body.source, 'agent');
    assert.equal(bookingPosts[0].body.status, 'pending');
  });

  it('accepts a body that names the key business and stamps it anyway', async () => {
    const bookingPosts: BookingPost[] = [];
    const res = await call(makeHandler(bookingPosts), {
      method: 'POST',
      path: '/api/agent/bookings',
      key: RAW_KEY_A,
      body: {
        name: 'Ana A',
        contact: '0917 000 0000',
        service: 'A Haircut',
        preferred: 'tomorrow morning',
        business_id: BUSINESS_A,
      },
    });
    assert.equal(res.code, 201);
    assert.equal(bookingPosts.length, 1);
    assert.equal(bookingPosts[0].body.business_id, BUSINESS_A);
  });

  it('rejects a booking with a missing service', async () => {
    const res = await call(makeHandler(), {
      method: 'POST',
      path: '/api/agent/bookings',
      key: RAW_KEY_A,
      body: { name: 'Ana A', contact: '0917', preferred: 'tomorrow' },
    });
    assert.equal(res.code, 400);
    assert.deepEqual(res.body, { error: 'invalid_booking', field: 'service' });
  });
});

describe('MCP endpoint', () => {
  it('requires auth for tools/list', async () => {
    const res = await call(makeHandler(), {
      method: 'POST',
      path: '/api/agent/mcp',
      body: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
    });
    assert.equal(res.code, 401);
  });

  it('answers initialize with the server identity', async () => {
    const res = await call(makeHandler(), {
      method: 'POST',
      path: '/api/agent/mcp',
      key: RAW_KEY_A,
      body: {
        jsonrpc: '2.0',
        id: 1,
        method: 'initialize',
        params: { protocolVersion: '2025-03-26', capabilities: {} },
      },
    });
    assert.equal(res.code, 200);
    const body = res.body as {
      result: { serverInfo: { name: string }; protocolVersion: string };
    };
    assert.equal(body.result.serverInfo.name, 'chatsuki-agent');
    assert.equal(body.result.protocolVersion, '2025-03-26');
  });

  it('lists exactly the five tools', async () => {
    const res = await call(makeHandler(), {
      method: 'POST',
      path: '/api/agent/mcp',
      key: RAW_KEY_A,
      body: { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    });
    assert.equal(res.code, 200);
    const body = res.body as { result: { tools: Array<{ name: string }> } };
    assert.deepEqual(
      body.result.tools.map((tool) => tool.name),
      [
        'get_availability',
        'list_bookings',
        'create_booking',
        'list_orders',
        'list_leads',
      ],
    );
  });

  it('scopes tools/call to the key business', async () => {
    const res = await call(makeHandler(), {
      method: 'POST',
      path: '/api/agent/mcp',
      key: RAW_KEY_A,
      body: {
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'list_bookings', arguments: {} },
      },
    });
    assert.equal(res.code, 200);
    const body = res.body as {
      result: { content: Array<{ text: string }>; isError: boolean };
    };
    assert.equal(body.result.isError, false);
    const payload = JSON.parse(body.result.content[0].text) as {
      bookings: Array<Record<string, unknown>>;
    };
    assert.equal(payload.bookings.length, 1);
    assert.equal(payload.bookings[0].service_name, 'A Haircut');
    assert.ok(!body.result.content[0].text.includes('B Secret Service'));
  });

  it('rejects a tools/call create_booking that names another business', async () => {
    const bookingPosts: BookingPost[] = [];
    const res = await call(makeHandler(bookingPosts), {
      method: 'POST',
      path: '/api/agent/mcp',
      key: RAW_KEY_A,
      body: {
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: {
          name: 'create_booking',
          arguments: {
            name: 'Ana A',
            contact: '0917 000 0000',
            service: 'A Haircut',
            preferred: 'tomorrow morning',
            business_id: BUSINESS_B,
          },
        },
      },
    });
    assert.equal(res.code, 200);
    const body = res.body as {
      result: { content: Array<{ text: string }>; isError: boolean };
    };
    assert.equal(body.result.isError, true);
    assert.ok(body.result.content[0].text.includes('business_mismatch'));
    assert.equal(bookingPosts.length, 0);
  });

  it('answers an unknown method with a JSON-RPC error', async () => {
    const res = await call(makeHandler(), {
      method: 'POST',
      path: '/api/agent/mcp',
      key: RAW_KEY_A,
      body: { jsonrpc: '2.0', id: 5, method: 'resources/list' },
    });
    assert.equal(res.code, 200);
    const body = res.body as { error: { code: number } };
    assert.equal(body.error.code, -32601);
  });

  it('accepts a notification with no reply body', async () => {
    const res = await call(makeHandler(), {
      method: 'POST',
      path: '/api/agent/mcp',
      key: RAW_KEY_A,
      body: { jsonrpc: '2.0', method: 'notifications/initialized' },
    });
    assert.equal(res.code, 202);
  });
});

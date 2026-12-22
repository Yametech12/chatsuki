import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it } from 'node:test';
import { NO_SHEET_PRICE_BLOCK, UPSTREAM_FALLBACK_REPLY, type FetchLike } from './chat';
import {
  createDeskBooking,
  createDeskHandler,
  loadBusinessIdentity,
  parsePreferredSchedule,
  pruneThrottleForTest,
  throttleEntryCountForTest,
} from './desk';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

/*
  GT-264: the per-business web desk endpoint. The desk must answer as
  the named business, from that business's own sheet only: business A
  never sees business B prices, a sheetless business quotes nothing
  (and never Chatsuki's own prices), an unknown business is a clean
  404 with the model never called, and the widget's guards (method,
  500-char cap, last-12 history, per-IP throttle, 30-message session
  cap) hold at parity.
*/

const ENV = {
  GEMINI_API_KEY: 'test-gemini-key',
  GEMINI_MODEL: 'test-model',
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
};

const BUSINESS_A = 'aaaaaaaa-1111-4000-8000-000000000001';
const BUSINESS_B = 'bbbbbbbb-2222-4000-8000-000000000002';
const BUSINESS_SHEETLESS = 'cccccccc-3333-4000-8000-000000000003';
const BUSINESS_UNKNOWN = 'dddddddd-4444-4000-8000-000000000004';
/* GT-306: fresh ids for the logging tests, so the per-business sheet
   cache in api/chat.ts starts cold for them. */
const BUSINESS_LOG_SHEET = 'eeeeeeee-5555-4000-8000-000000000005';
const BUSINESS_LOG_EMPTY = 'ffffffff-6666-4000-8000-000000000006';

/* GT-306: business A also answers to its desk slug. */
const SLUG_TO_ID: Record<string, string> = {
  'kapehan-a': BUSINESS_A,
};

const BUSINESSES: Record<
  string,
  { name: string; sheet: Array<{ name: string; price: number; unit: string | null }> }
> = {
  [BUSINESS_A]: {
    name: 'Kapehan A',
    sheet: [{ name: 'A Brew', price: 111, unit: null }],
  },
  [BUSINESS_B]: {
    name: 'Kapehan B',
    sheet: [{ name: 'B Brew', price: 222, unit: null }],
  },
  [BUSINESS_SHEETLESS]: { name: 'Salon Walay Presyo', sheet: [] },
  [BUSINESS_LOG_SHEET]: {
    name: 'Kapehan Log',
    sheet: [{ name: 'Log Brew', price: 150, unit: null }],
  },
  [BUSINESS_LOG_EMPTY]: { name: 'Bakery Walay Sheet', sheet: [] },
};

interface GeminiCall {
  systemText: string;
  contents: Array<{ role: string; parts: Array<{ text: string }> }>;
}

interface BookingCall {
  url: string;
  body: Record<string, unknown>;
}

function makeFetch(
  geminiCalls: GeminiCall[],
  bookingLog?: BookingCall[],
  bookingFails = false,
): FetchLike {
  return async (url, init) => {
    if (url.includes('generativelanguage.googleapis.com')) {
      const parsed = JSON.parse(init?.body ?? '{}') as {
        system_instruction?: { parts?: Array<{ text?: string }> };
        contents?: GeminiCall['contents'];
      };
      geminiCalls.push({
        systemText: parsed.system_instruction?.parts?.[0]?.text ?? '',
        contents: parsed.contents ?? [],
      });
      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: 'Grounded answer.' }] } }],
        }),
      };
    }
    if (url.includes('/rest/v1/businesses')) {
      const idMatch = url.match(/id=eq\.([^&]+)/);
      const slugMatch = url.match(/slug=eq\.([^&]+)/);
      let id = idMatch ? decodeURIComponent(idMatch[1]) : '';
      if (slugMatch) {
        id = SLUG_TO_ID[decodeURIComponent(slugMatch[1])] ?? '';
      }
      const business = BUSINESSES[id];
      return {
        ok: true,
        status: 200,
        json: async () => (business ? [{ id, name: business.name }] : []),
      };
    }
    if (url.includes('/rest/v1/bookings')) {
      if (init?.method !== 'POST') return { ok: true, status: 200, json: async () => [] };
      bookingLog?.push({
        url,
        body: JSON.parse(init?.body ?? '{}') as Record<string, unknown>,
      });
      if (bookingFails) {
        return {
          ok: false,
          status: 500,
          json: async () => ({ message: 'upstream detail that must not leak' }),
        };
      }
      return { ok: true, status: 201, json: async () => null };
    }
    if (url.includes('/rest/v1/price_sheet_items')) {
      const match = url.match(/business_id=eq\.([^&]+)/);
      const id = match ? decodeURIComponent(match[1]) : '';
      return {
        ok: true,
        status: 200,
        json: async () => BUSINESSES[id]?.sheet ?? [],
      };
    }
    return { ok: false, status: 404, json: async () => null };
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

function makeHandler(geminiCalls: GeminiCall[]) {
  return createDeskHandler({ env: ENV, fetchFn: makeFetch(geminiCalls) });
}

async function postDesk(
  handler: ReturnType<typeof makeHandler>,
  ip: string,
  body: unknown,
): Promise<MockRes> {
  const res = makeRes();
  await handler(
    { method: 'POST', headers: { 'x-vercel-forwarded-for': ip }, body },
    res,
  );
  return res;
}

describe('per-business grounding', () => {
  it('answers as business A from A sheet only, never B prices', async () => {
    const calls: GeminiCall[] = [];
    const res = await postDesk(makeHandler(calls), '10.0.0.1', {
      business: BUSINESS_A,
      messages: [{ role: 'user', text: 'How much is a brew?' }],
    });
    assert.equal(res.code, 200);
    assert.equal((res.body as { reply?: string }).reply, 'Grounded answer.');
    assert.equal(calls.length, 1);
    const system = calls[0].systemText;
    assert.ok(system.includes('front desk assistant of Kapehan A'));
    assert.ok(system.includes('A Brew'));
    assert.ok(system.includes('₱111'));
    assert.ok(!system.includes('B Brew'));
    assert.ok(!system.includes('222'));
    assert.ok(!system.includes('5,500'));
  });

  it('answers as business B from B sheet only, never A prices', async () => {
    const calls: GeminiCall[] = [];
    const res = await postDesk(makeHandler(calls), '10.0.0.2', {
      business: BUSINESS_B,
      messages: [{ role: 'user', text: 'How much is a brew?' }],
    });
    assert.equal(res.code, 200);
    assert.equal(calls.length, 1);
    const system = calls[0].systemText;
    assert.ok(system.includes('front desk assistant of Kapehan B'));
    assert.ok(system.includes('B Brew'));
    assert.ok(system.includes('₱222'));
    assert.ok(!system.includes('A Brew'));
    assert.ok(!system.includes('111'));
  });

  it('sheetless business gets the no-prices block, never Chatsuki prices', async () => {
    const calls: GeminiCall[] = [];
    const res = await postDesk(makeHandler(calls), '10.0.0.3', {
      business: BUSINESS_SHEETLESS,
      messages: [{ role: 'user', text: 'How much is a haircut?' }],
    });
    assert.equal(res.code, 200);
    assert.equal(calls.length, 1);
    const system = calls[0].systemText;
    assert.ok(system.includes('front desk assistant of Salon Walay Presyo'));
    assert.ok(system.includes(NO_SHEET_PRICE_BLOCK));
    assert.ok(!system.includes('5,500'));
    assert.ok(!system.includes('12,000'));
  });
});

describe('business resolution', () => {
  it('unknown business returns a clean 404 and never calls the model', async () => {
    const calls: GeminiCall[] = [];
    const res = await postDesk(makeHandler(calls), '10.0.1.1', {
      business: BUSINESS_UNKNOWN,
      messages: [{ role: 'user', text: 'Hello?' }],
    });
    assert.equal(res.code, 404);
    assert.equal((res.body as { error?: string }).error, 'business_not_found');
    assert.equal(calls.length, 0);
  });

  it('malformed identifier returns 404, missing identifier returns 400', async () => {
    const handler = makeHandler([]);
    const malformed = await postDesk(handler, '10.0.1.2', {
      business: 'bad id!',
      messages: [{ role: 'user', text: 'Hello?' }],
    });
    assert.equal(malformed.code, 404);
    const missing = await postDesk(handler, '10.0.1.3', {
      messages: [{ role: 'user', text: 'Hello?' }],
    });
    assert.equal(missing.code, 400);
    assert.equal((missing.body as { error?: string }).error, 'business_required');
  });

  it('GET info returns the business name, and 404 for unknown', async () => {
    const handler = makeHandler([]);
    const okRes = makeRes();
    await handler(
      { method: 'GET', headers: {}, query: { business: BUSINESS_A } },
      okRes,
    );
    assert.equal(okRes.code, 200);
    assert.equal((okRes.body as { name?: string }).name, 'Kapehan A');

    const missingRes = makeRes();
    await handler(
      { method: 'GET', headers: {}, query: { business: BUSINESS_UNKNOWN } },
      missingRes,
    );
    assert.equal(missingRes.code, 404);
    assert.equal(
      (missingRes.body as { error?: string }).error,
      'business_not_found',
    );
  });

  it('loadBusinessIdentity resolves known and unknown ids', async () => {
    const fetchFn = makeFetch([]);
    const known = await loadBusinessIdentity(ENV, fetchFn, BUSINESS_B);
    assert.equal(known?.name, 'Kapehan B');
    const unknown = await loadBusinessIdentity(ENV, fetchFn, BUSINESS_UNKNOWN);
    assert.equal(unknown, null);
  });
});

describe('GT-306: desk slug resolution', () => {
  it('loadBusinessIdentity resolves a slug to the canonical business id', async () => {
    const fetchFn = makeFetch([]);
    const bySlug = await loadBusinessIdentity(ENV, fetchFn, 'kapehan-a');
    assert.equal(bySlug?.id, BUSINESS_A);
    assert.equal(bySlug?.name, 'Kapehan A');
    const unknownSlug = await loadBusinessIdentity(ENV, fetchFn, 'no-such-desk');
    assert.equal(unknownSlug, null);
  });

  it('GET info returns the business name for a slug', async () => {
    const handler = makeHandler([]);
    const res = makeRes();
    await handler(
      { method: 'GET', headers: {}, query: { business: 'kapehan-a' } },
      res,
    );
    assert.equal(res.code, 200);
    assert.equal((res.body as { name?: string }).name, 'Kapehan A');
  });

  it('an unknown slug gets the same 404 as an unknown id', async () => {
    const calls: GeminiCall[] = [];
    const res = await postDesk(makeHandler(calls), '10.0.9.1', {
      business: 'no-such-desk',
      messages: [{ role: 'user', text: 'Hello?' }],
    });
    assert.equal(res.code, 404);
    assert.equal((res.body as { error?: string }).error, 'business_not_found');
    assert.equal(calls.length, 0);
  });

  it('chat by slug answers as the business, grounded on its own sheet', async () => {
    const calls: GeminiCall[] = [];
    const res = await postDesk(makeHandler(calls), '10.0.9.2', {
      business: 'kapehan-a',
      messages: [{ role: 'user', text: 'How much is a brew?' }],
    });
    assert.equal(res.code, 200);
    assert.equal(calls.length, 1);
    assert.ok(calls[0].systemText.includes('front desk assistant of Kapehan A'));
    assert.ok(calls[0].systemText.includes('A Brew'));
  });

  it('a booking placed by slug is written against the canonical business id', async () => {
    const bookingLog: BookingCall[] = [];
    const handler = createDeskHandler({
      env: ENV,
      fetchFn: makeFetch([], bookingLog),
    });
    const res = await postDesk(handler, '10.0.9.3', {
      business: 'kapehan-a',
      action: 'booking',
      booking: {
        name: 'Ana Santos',
        contact: '0917 555 0148',
        service: 'A Brew',
        preferred: 'Saturday 3pm',
      },
    });
    assert.equal(res.code, 200);
    assert.equal(bookingLog.length, 1);
    assert.equal(bookingLog[0].body.business_id, BUSINESS_A);
  });
});

describe('guard parity with the widget handler', () => {
  it('rejects non-POST chat methods with 405', async () => {
    const handler = makeHandler([]);
    const res = makeRes();
    await handler(
      {
        method: 'PUT',
        headers: { 'x-vercel-forwarded-for': '10.0.2.1' },
        body: {
          business: BUSINESS_A,
          messages: [{ role: 'user', text: 'Hi' }],
        },
      },
      res,
    );
    assert.equal(res.code, 405);
    assert.equal((res.body as { error?: string }).error, 'method_not_allowed');
  });

  it('rejects an empty message list with 400', async () => {
    const res = await postDesk(makeHandler([]), '10.0.2.2', {
      business: BUSINESS_A,
      messages: [],
    });
    assert.equal(res.code, 400);
    assert.equal((res.body as { error?: string }).error, 'no_messages');
  });

  it('caps each message at 500 characters', async () => {
    const calls: GeminiCall[] = [];
    const res = await postDesk(makeHandler(calls), '10.0.2.3', {
      business: BUSINESS_A,
      messages: [{ role: 'user', text: 'x'.repeat(600) }],
    });
    assert.equal(res.code, 200);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].contents[0].parts[0].text.length, 500);
  });

  it('keeps only the last 12 messages of history', async () => {
    const calls: GeminiCall[] = [];
    const messages = Array.from({ length: 20 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'model',
      text: `m${i}`,
    }));
    const res = await postDesk(makeHandler(calls), '10.0.2.4', {
      business: BUSINESS_A,
      messages,
    });
    assert.equal(res.code, 200);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].contents.length, 12);
    assert.equal(calls[0].contents[0].parts[0].text, 'm8');
  });

  it('enforces the 30 user-message session cap', async () => {
    const calls: GeminiCall[] = [];
    const messages = Array.from({ length: 31 }, (_, i) => ({
      role: 'user',
      text: `q${i + 1}`,
    }));
    const res = await postDesk(makeHandler(calls), '10.0.2.5', {
      business: BUSINESS_A,
      messages,
    });
    assert.equal(res.code, 429);
    assert.ok((res.body as { reply?: string }).reply?.includes('limit'));
    assert.equal(calls.length, 0);
  });

  it('throttles the eleventh request in a minute from one IP', async () => {
    const calls: GeminiCall[] = [];
    const handler = makeHandler(calls);
    let last: MockRes | undefined;
    for (let i = 0; i < 11; i += 1) {
      last = await postDesk(handler, '10.0.2.6', {
        business: BUSINESS_A,
        messages: [{ role: 'user', text: `Ping ${i}` }],
      });
      if (i < 10) assert.equal(last.code, 200);
    }
    assert.equal(last?.code, 429);
    assert.ok((last?.body as { reply?: string }).reply);
  });
});

describe('GT-264 owner addition: Tagalog mode is Taglish', () => {
  it('a tl mode desk request instructs the model to reply in Taglish', async () => {
    const calls: GeminiCall[] = [];
    const res = await postDesk(makeHandler(calls), '10.0.3.1', {
      business: BUSINESS_A,
      messages: [{ role: 'user', text: 'Magkano ang brew?' }],
      lang: 'tl',
    });
    assert.equal(res.code, 200);
    assert.equal(calls.length, 1);
    assert.ok(calls[0].systemText.includes('Reply in Taglish'));
    assert.ok(calls[0].systemText.includes('never formal pure Tagalog'));
    assert.ok(!calls[0].systemText.includes('Reply in Tagalog.'));
  });

  it('the tl mode busy fallback reply is Taglish', async () => {
    const handler = makeHandler([]);
    let last: MockRes | undefined;
    for (let i = 0; i < 11; i += 1) {
      last = await postDesk(handler, '10.0.3.2', {
        business: BUSINESS_A,
        messages: [{ role: 'user', text: `Ping ${i}` }],
        lang: 'tl',
      });
      if (i < 10) assert.equal(last.code, 200);
    }
    assert.equal(last?.code, 429);
    const reply = (last?.body as { reply?: string }).reply ?? '';
    assert.ok(reply.includes('Busy lang kami ngayon'));
    assert.ok(reply.includes('Wait lang'));
    assert.ok(reply.includes('magtanong'));
  });

  it('the tl mode session-full fallback reply is Taglish', async () => {
    const messages = Array.from({ length: 31 }, (_, i) => ({
      role: 'user',
      text: `q${i + 1}`,
    }));
    const res = await postDesk(makeHandler([]), '10.0.3.3', {
      business: BUSINESS_A,
      messages,
      lang: 'tl',
    });
    assert.equal(res.code, 429);
    const reply = (res.body as { reply?: string }).reply ?? '';
    assert.ok(reply.includes('I-refresh'));
    assert.ok(reply.includes('bagong conversation'));
  });
});

describe('GT-290 B1: GET name lookup throttle', () => {
  it('throttles the eleventh GET in a minute from one IP without calling Supabase again', async () => {
    const geminiCalls: GeminiCall[] = [];
    const baseFetch = makeFetch(geminiCalls);
    let businessLookups = 0;
    const countingFetch: FetchLike = async (url, init) => {
      if (url.includes('/rest/v1/businesses')) businessLookups += 1;
      return baseFetch(url, init);
    };
    const handler = createDeskHandler({ env: ENV, fetchFn: countingFetch });
    let last: MockRes | undefined;
    for (let i = 0; i < 11; i += 1) {
      const res = makeRes();
      await handler(
        {
          method: 'GET',
          headers: { 'x-vercel-forwarded-for': '10.0.9.1' },
          query: { business: BUSINESS_A },
        },
        res,
      );
      if (i < 10) {
        assert.equal(res.code, 200);
        assert.equal((res.body as { name?: string }).name, 'Kapehan A');
      }
      last = res;
    }
    assert.equal(last?.code, 429);
    assert.deepEqual(last?.body, { error: 'rate_limited' });
    assert.equal(businessLookups, 10);
  });

  it('GET throttling does not consume the POST chat budget for the same IP', async () => {
    const handler = makeHandler([]);
    for (let i = 0; i < 11; i += 1) {
      const res = makeRes();
      await handler(
        {
          method: 'GET',
          headers: { 'x-vercel-forwarded-for': '10.0.9.2' },
          query: { business: BUSINESS_A },
        },
        res,
      );
      if (i === 10) assert.equal(res.code, 429);
    }
    const postRes = await postDesk(handler, '10.0.9.2', {
      business: BUSINESS_A,
      messages: [{ role: 'user', text: 'Hello?' }],
    });
    assert.equal(postRes.code, 200);
  });
});

describe('GT-291: desk booking capture', () => {
  const BOOKING = {
    name: 'Maria Clara',
    contact: '0917 555 0101',
    service: 'Haircut and color',
    preferred: 'Saturday around 10 in the morning',
    notes: 'First time customer.',
  };

  function bookingHandler(bookingLog: BookingCall[], bookingFails = false) {
    return createDeskHandler({
      env: ENV,
      fetchFn: makeFetch([], bookingLog, bookingFails),
    });
  }

  async function postBooking(
    handler: ReturnType<typeof bookingHandler>,
    ip: string,
    body: unknown,
  ): Promise<MockRes> {
    const res = makeRes();
    await handler(
      { method: 'POST', headers: { 'x-vercel-forwarded-for': ip }, body },
      res,
    );
    return res;
  }

  it('happy path inserts one pending desk booking and returns 200 ok', async () => {
    const bookingLog: BookingCall[] = [];
    const res = await postBooking(bookingHandler(bookingLog), '10.0.20.1', {
      business: BUSINESS_A,
      action: 'booking',
      booking: BOOKING,
    });
    assert.equal(res.code, 200);
    assert.deepEqual(res.body, { ok: true });
    assert.equal(bookingLog.length, 1);
    assert.equal(bookingLog[0].url, 'https://example.supabase.co/rest/v1/bookings');
    const row = bookingLog[0].body;
    assert.equal(row.business_id, BUSINESS_A);
    assert.equal(row.service_name, 'Haircut and color');
    assert.equal(row.customer_name, 'Maria Clara');
    assert.equal(row.customer_mobile, '0917 555 0101');
    assert.equal(row.scheduled_for, null);
    assert.equal(row.status, 'pending');
    assert.equal(row.source, 'desk');
    assert.equal(
      row.notes,
      'Preferred: Saturday around 10 in the morning\nContact: 0917 555 0101\nFirst time customer.',
    );
  });

  it('omits the visitor notes line when no notes are given', async () => {
    const bookingLog: BookingCall[] = [];
    const { notes: _notes, ...withoutNotes } = BOOKING;
    const res = await postBooking(bookingHandler(bookingLog), '10.0.20.2', {
      business: BUSINESS_A,
      action: 'booking',
      booking: withoutNotes,
    });
    assert.equal(res.code, 200);
    assert.equal(bookingLog.length, 1);
    assert.equal(
      bookingLog[0].body.notes,
      'Preferred: Saturday around 10 in the morning\nContact: 0917 555 0101',
    );
  });

  it('a missing required field is a 400 naming the field, with no insert', async () => {
    const bookingLog: BookingCall[] = [];
    const { contact: _contact, ...withoutContact } = BOOKING;
    const res = await postBooking(bookingHandler(bookingLog), '10.0.20.3', {
      business: BUSINESS_A,
      action: 'booking',
      booking: withoutContact,
    });
    assert.equal(res.code, 400);
    assert.deepEqual(res.body, { error: 'invalid_booking', field: 'contact' });
    assert.equal(bookingLog.length, 0);
  });

  it('an oversized field is a 400 naming the field, with no insert', async () => {
    const bookingLog: BookingCall[] = [];
    const res = await postBooking(bookingHandler(bookingLog), '10.0.20.4', {
      business: BUSINESS_A,
      action: 'booking',
      booking: { ...BOOKING, name: 'n'.repeat(121) },
    });
    assert.equal(res.code, 400);
    assert.deepEqual(res.body, { error: 'invalid_booking', field: 'name' });
    assert.equal(bookingLog.length, 0);
  });

  it('an unknown business is the same 404 as chat, with no insert', async () => {
    const bookingLog: BookingCall[] = [];
    const res = await postBooking(bookingHandler(bookingLog), '10.0.20.5', {
      business: BUSINESS_UNKNOWN,
      action: 'booking',
      booking: BOOKING,
    });
    assert.equal(res.code, 404);
    assert.deepEqual(res.body, { error: 'business_not_found' });
    assert.equal(bookingLog.length, 0);
  });

  it('the eleventh booking in a minute from one IP is throttled with 429', async () => {
    const bookingLog: BookingCall[] = [];
    const handler = bookingHandler(bookingLog);
    let last: MockRes | undefined;
    for (let i = 0; i < 11; i += 1) {
      last = await postBooking(handler, '10.0.20.6', {
        business: BUSINESS_A,
        action: 'booking',
        booking: BOOKING,
      });
      if (i < 10) assert.equal(last.code, 200);
    }
    assert.equal(last?.code, 429);
    assert.ok((last?.body as { reply?: string }).reply);
    assert.equal(bookingLog.length, 10);
  });

  it('an upstream insert failure is a plain 502 that leaks nothing', async () => {
    const bookingLog: BookingCall[] = [];
    const res = await postBooking(bookingHandler(bookingLog, true), '10.0.20.7', {
      business: BUSINESS_A,
      action: 'booking',
      booking: BOOKING,
    });
    assert.equal(res.code, 502);
    assert.deepEqual(res.body, { error: 'booking_unavailable' });
    assert.ok(!JSON.stringify(res.body).includes('upstream detail'));
  });
});

describe('GT-290 B1: throttle map pruning', () => {
  it('pruning deletes entries whose timestamps have all expired and keeps throttle semantics', async () => {
    const handler = makeHandler([]);
    for (const ip of ['10.0.10.1', '10.0.10.2']) {
      const res = await postDesk(handler, ip, {
        business: BUSINESS_A,
        messages: [{ role: 'user', text: 'Hi' }],
      });
      assert.equal(res.code, 200);
    }
    assert.ok(throttleEntryCountForTest() >= 2);
    pruneThrottleForTest(Date.now() + 120_000);
    assert.equal(throttleEntryCountForTest(), 0);
    const res = await postDesk(handler, '10.0.10.1', {
      business: BUSINESS_A,
      messages: [{ role: 'user', text: 'Hi again' }],
    });
    assert.equal(res.code, 200);
  });
});

describe('GT-291: durable rate limiter (011_rate_limits.sql), fail open', () => {
  function makeDurableFetch(
    geminiCalls: GeminiCall[],
    rpcResult: boolean | 'error',
    rpcBuckets?: string[],
  ): FetchLike {
    const base = makeFetch(geminiCalls);
    return async (url, init) => {
      if (url.includes('/rest/v1/rpc/rate_limit_hit')) {
        const parsed = JSON.parse(init?.body ?? '{}') as { p_bucket?: string };
        if (parsed.p_bucket) rpcBuckets?.push(parsed.p_bucket);
        if (rpcResult === 'error') {
          return { ok: false, status: 404, json: async () => null };
        }
        return { ok: true, status: 200, json: async () => rpcResult };
      }
      return base(url, init);
    };
  }

  it('throttles the first POST with 429 when the shared limit says over, bucket desk', async () => {
    const calls: GeminiCall[] = [];
    const buckets: string[] = [];
    const handler = createDeskHandler({
      env: ENV,
      fetchFn: makeDurableFetch(calls, true, buckets),
    });
    const res = await postDesk(handler, '10.9.0.1', {
      business: BUSINESS_A,
      messages: [{ role: 'user', text: 'Hi' }],
      lang: 'en',
    });
    assert.equal(res.code, 429);
    assert.ok((res.body as { reply?: string }).reply);
    assert.deepEqual(buckets, ['desk']);
    assert.equal(calls.length, 0);
  });

  it('throttles the first GET name lookup with 429 when the shared limit says over, bucket desk-get', async () => {
    const buckets: string[] = [];
    const handler = createDeskHandler({
      env: ENV,
      fetchFn: makeDurableFetch([], true, buckets),
    });
    const res = makeRes();
    await handler(
      {
        method: 'GET',
        headers: { 'x-vercel-forwarded-for': '10.9.0.2' },
        query: { business: BUSINESS_A },
      },
      res,
    );
    assert.equal(res.code, 429);
    assert.deepEqual(res.body, { error: 'rate_limited' });
    assert.deepEqual(buckets, ['desk-get']);
  });

  it('fails open when the RPC errors (011 not applied): chat and GET are served normally', async () => {
    const calls: GeminiCall[] = [];
    const handler = createDeskHandler({
      env: ENV,
      fetchFn: makeDurableFetch(calls, 'error'),
    });
    const post = await postDesk(handler, '10.9.0.3', {
      business: BUSINESS_A,
      messages: [{ role: 'user', text: 'Hi' }],
      lang: 'en',
    });
    assert.equal(post.code, 200);
    const getRes = makeRes();
    await handler(
      {
        method: 'GET',
        headers: { 'x-vercel-forwarded-for': '10.9.0.3' },
        query: { business: BUSINESS_A },
      },
      getRes,
    );
    assert.equal(getRes.code, 200);
    assert.deepEqual(getRes.body, { name: 'Kapehan A' });
  });
});

describe('GT-292 Phase A: strict payload validation on /api/desk', () => {
  it('rejects an invalid lang value with 400 and never calls the model', async () => {
    const calls: GeminiCall[] = [];
    const res = await postDesk(makeHandler(calls), '10.0.30.1', {
      business: BUSINESS_A,
      messages: [{ role: 'user', text: 'Hi' }],
      lang: 'fr',
    });
    assert.equal(res.code, 400);
    assert.deepEqual(res.body, { error: 'invalid_request', field: 'lang' });
    assert.equal(calls.length, 0);
  });

  it('rejects unknown roles and non-string text, naming the field', async () => {
    const calls: GeminiCall[] = [];
    const handler = makeHandler(calls);
    const badRole = await postDesk(handler, '10.0.30.2', {
      business: BUSINESS_A,
      messages: [{ role: 'system', text: 'Hi' }],
    });
    assert.equal(badRole.code, 400);
    assert.deepEqual(badRole.body, { error: 'invalid_request', field: 'role' });
    const badText = await postDesk(handler, '10.0.30.3', {
      business: BUSINESS_A,
      messages: [{ role: 'user', text: 42 }],
    });
    assert.equal(badText.code, 400);
    assert.deepEqual(badText.body, { error: 'invalid_request', field: 'text' });
    assert.equal(calls.length, 0);
  });

  it('rejects a non-array messages value, a non-object body, and a non-string action', async () => {
    const calls: GeminiCall[] = [];
    const handler = makeHandler(calls);
    const notArray = await postDesk(handler, '10.0.30.4', {
      business: BUSINESS_A,
      messages: 'hello',
    });
    assert.equal(notArray.code, 400);
    assert.deepEqual(notArray.body, { error: 'invalid_request', field: 'messages' });
    const arrayBody = await postDesk(handler, '10.0.30.5', ['not', 'an', 'object']);
    assert.equal(arrayBody.code, 400);
    assert.deepEqual(arrayBody.body, { error: 'invalid_request', field: 'body' });
    const badAction = await postDesk(handler, '10.0.30.6', {
      business: BUSINESS_A,
      action: 42,
      messages: [{ role: 'user', text: 'Hi' }],
    });
    assert.equal(badAction.code, 400);
    assert.deepEqual(badAction.body, { error: 'invalid_request', field: 'action' });
    assert.equal(calls.length, 0);
  });

  it('rejects a single message beyond the raw cap and a whole body beyond the size cap', async () => {
    const calls: GeminiCall[] = [];
    const handler = makeHandler(calls);
    const bigMessage = await postDesk(handler, '10.0.30.7', {
      business: BUSINESS_A,
      messages: [{ role: 'user', text: 'x'.repeat(5001) }],
    });
    assert.equal(bigMessage.code, 400);
    assert.deepEqual(bigMessage.body, { error: 'invalid_request', field: 'text' });
    const bigBody = await postDesk(handler, '10.0.30.8', {
      business: BUSINESS_A,
      messages: Array.from({ length: 50 }, (_, i) => ({
        role: i % 2 === 0 ? 'user' : 'model',
        text: 'x'.repeat(500),
      })),
    });
    assert.equal(bigBody.code, 400);
    assert.deepEqual(bigBody.body, { error: 'payload_too_large' });
    assert.equal(calls.length, 0);
  });

  it('an unknown business is 404 first, even with an empty message list', async () => {
    const calls: GeminiCall[] = [];
    const res = await postDesk(makeHandler(calls), '10.0.30.9', {
      business: BUSINESS_UNKNOWN,
      messages: [],
    });
    assert.equal(res.code, 404);
    assert.deepEqual(res.body, { error: 'business_not_found' });
    assert.equal(calls.length, 0);
  });
});

describe('GT-292 Phase A: booking partySize', () => {
  const BOOKING = {
    name: 'Maria Clara',
    contact: '0917 555 0101',
    service: 'Haircut and color',
    preferred: 'Saturday around 10 in the morning',
    notes: 'First time customer.',
  };

  function bookingHandler(bookingLog: BookingCall[]) {
    return createDeskHandler({
      env: ENV,
      fetchFn: makeFetch([], bookingLog),
    });
  }

  async function postBooking(
    handler: ReturnType<typeof bookingHandler>,
    ip: string,
    booking: unknown,
  ): Promise<MockRes> {
    const res = makeRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-vercel-forwarded-for': ip },
        body: { business: BUSINESS_A, action: 'booking', booking },
      },
      res,
    );
    return res;
  }

  it('stores a valid partySize as a Party size notes line after Contact', async () => {
    const bookingLog: BookingCall[] = [];
    const res = await postBooking(bookingHandler(bookingLog), '10.0.31.1', {
      ...BOOKING,
      partySize: 4,
    });
    assert.equal(res.code, 200);
    assert.deepEqual(res.body, { ok: true });
    assert.equal(bookingLog.length, 1);
    assert.equal(
      bookingLog[0].body.notes,
      'Preferred: Saturday around 10 in the morning\nContact: 0917 555 0101\nParty size: 4\nFirst time customer.',
    );
  });

  it('accepts the boundary values 1 and 200', async () => {
    const bookingLog: BookingCall[] = [];
    const handler = bookingHandler(bookingLog);
    const one = await postBooking(handler, '10.0.31.2', { ...BOOKING, partySize: 1 });
    assert.equal(one.code, 200);
    const twoHundred = await postBooking(handler, '10.0.31.3', {
      ...BOOKING,
      partySize: 200,
    });
    assert.equal(twoHundred.code, 200);
    assert.equal(bookingLog.length, 2);
    assert.ok(String(bookingLog[1].body.notes).includes('Party size: 200'));
  });

  it('rejects out-of-range, fractional, and non-number partySize values with no insert', async () => {
    const bookingLog: BookingCall[] = [];
    const handler = bookingHandler(bookingLog);
    const badValues: unknown[] = [0, 201, -2, 2.5, '4', true];
    for (let i = 0; i < badValues.length; i += 1) {
      const res = await postBooking(handler, `10.0.31.${10 + i}`, {
        ...BOOKING,
        partySize: badValues[i],
      });
      assert.equal(res.code, 400, `partySize ${String(badValues[i])}`);
      assert.deepEqual(res.body, { error: 'invalid_booking', field: 'partySize' });
    }
    assert.equal(bookingLog.length, 0);
  });

  it('createDeskBooking writes the Party size line and stays timeout bounded', async () => {
    const bookingLog: BookingCall[] = [];
    const ok = await createDeskBooking(ENV, makeFetch([], bookingLog), {
      businessId: BUSINESS_A,
      name: BOOKING.name,
      contact: BOOKING.contact,
      service: BOOKING.service,
      preferred: BOOKING.preferred,
      partySize: 12,
    });
    assert.equal(ok, true);
    assert.equal(
      bookingLog[0].body.notes,
      'Preferred: Saturday around 10 in the morning\nContact: 0917 555 0101\nParty size: 12',
    );

    const hanging = (_url: string, init?: { signal?: AbortSignal }) =>
      new Promise<never>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    const started = Date.now();
    const failed = await createDeskBooking(ENV, hanging as unknown as FetchLike, {
      businessId: BUSINESS_A,
      name: BOOKING.name,
      contact: BOOKING.contact,
      service: BOOKING.service,
      preferred: BOOKING.preferred,
    });
    const elapsed = Date.now() - started;
    assert.equal(failed, false);
    assert.ok(elapsed < 10_000, `booking write must be bounded, took ${elapsed}ms`);
  });

  it('the desk page carries the optional party size field and sends it as a number', () => {
    const html = readFileSync(join(repoRoot, 'public/desk.html'), 'utf8');
    const js = readFileSync(join(repoRoot, 'public/desk.js'), 'utf8');
    assert.ok(html.includes('Party size or quantity (optional)'));
    assert.ok(html.includes('id="booking-party-size"'));
    assert.ok(js.includes('booking.partySize = partySizeValue'));
    assert.ok(html.includes('it does not reserve a'));
    assert.ok(!html.includes('\u2014'));
  });

  it('GT-302: the desk page session cap matches the server (30th message is sent)', () => {
    const js = readFileSync(join(repoRoot, 'public/desk.js'), 'utf8');
    assert.ok(js.includes('if (userCount > SESSION_USER_CAP)'));
    assert.ok(!js.includes('if (userCount >= SESSION_USER_CAP)'));
  });

  it('GT-335 F-24: the desk page shows the server reply whenever one arrives, with no 502 branch', () => {
    const js = readFileSync(join(repoRoot, 'public/desk.js'), 'utf8');
    assert.ok(js.includes('result.data && result.data.reply'));
    assert.ok(!js.includes('502'));
  });
});

describe('GT-303: desk scheduled_for from a parseable preferred schedule', () => {
  it('parsePreferredSchedule only accepts directly parseable date-like text', () => {
    assert.equal(
      parsePreferredSchedule('2026-12-24T18:00:00+08:00'),
      new Date(Date.parse('2026-12-24T18:00:00+08:00')).toISOString(),
    );
    /* GT-308: a naive value is the visitor's Asia/Manila wall
       clock, so 18:00 naive lands at 10:00 UTC, not 18:00 UTC. */
    assert.equal(parsePreferredSchedule('2026-12-24 18:00'), '2026-12-24T10:00:00.000Z');
    assert.equal(parsePreferredSchedule('tomorrow 6pm'), null);
    assert.equal(parsePreferredSchedule('Friday evening'), null);
    assert.equal(parsePreferredSchedule('Saturday around 10 in the morning'), null);
    assert.equal(parsePreferredSchedule(''), null);
    assert.equal(parsePreferredSchedule(undefined), null);
    assert.equal(parsePreferredSchedule(null), null);
  });

  it('GT-308: parsePreferredSchedule keeps explicit zones and reads naive as Manila', () => {
    /* An explicit offset keeps its own meaning. */
    assert.equal(
      parsePreferredSchedule('2026-12-24T18:00:00+08:00'),
      '2026-12-24T10:00:00.000Z',
    );
    /* A trailing Z is already UTC and stays put. */
    assert.equal(
      parsePreferredSchedule('2026-12-24T18:00:00Z'),
      '2026-12-24T18:00:00.000Z',
    );
    /* A naive ISO value is Manila wall clock: 18:00 there is
       10:00 UTC. */
    assert.equal(
      parsePreferredSchedule('2026-12-24T18:00:00'),
      '2026-12-24T10:00:00.000Z',
    );
    /* A naive month-name value follows the same rule. */
    assert.equal(
      parsePreferredSchedule('Dec 24, 2026 6:00 PM'),
      '2026-12-24T10:00:00.000Z',
    );
  });

  it('GT-342 B-02: day-first and bare-hour shapes parse as Manila time in any runtime zone', () => {
    /* Every named shape is 18:00 Asia/Manila, so 10:00 UTC.
       This test runs under both TZ=UTC and TZ=Asia/Manila. */
    const expected = '2026-12-24T10:00:00.000Z';
    assert.equal(parsePreferredSchedule('24 Dec 2026 18:00'), expected);
    assert.equal(parsePreferredSchedule('Dec 24, 2026 6pm'), expected);
    assert.equal(parsePreferredSchedule('2026-12-24T18'), expected);
    assert.equal(parsePreferredSchedule('2026-12-24 18'), expected);
    assert.equal(parsePreferredSchedule('Dec 24, 2026 6:00pm'), expected);
    assert.equal(parsePreferredSchedule('December 24, 2026 at 6:00 PM'), expected);
    /* Day-first with a bare hour and an am/pm marker, and
       month-first with a bare hour and a space before the marker. */
    assert.equal(parsePreferredSchedule('24 Dec 2026 6pm'), expected);
    assert.equal(parsePreferredSchedule('Dec 24, 2026 6 pm'), expected);
  });

  it('GT-342 B-02: a naive shape the decomposer does not cover returns null, never a shifted time', () => {
    /* Weekday-prefixed input is accepted by Date.parse but matches
       no decomposer pattern, so the old parse-then-shift path
       would have landed it 8 hours off under a Manila runtime.
       It now returns null and the preferred text stays in the
       booking notes for the business to confirm. */
    assert.equal(parsePreferredSchedule('Thu, 24 Dec 2026 18:00:00'), null);
  });

  it('an ISO-like preferred lands in the inserted booking row scheduled_for', async () => {
    const bookingLog: BookingCall[] = [];
    const handler = createDeskHandler({
      env: ENV,
      fetchFn: makeFetch([], bookingLog),
    });
    const res = makeRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-vercel-forwarded-for': '10.0.40.1' },
        body: {
          business: BUSINESS_A,
          action: 'booking',
          booking: {
            name: 'Maria Clara',
            contact: '0917 555 0101',
            service: 'Haircut and color',
            preferred: '2026-12-24T18:00:00+08:00',
          },
        },
      },
      res,
    );
    assert.equal(res.code, 200);
    assert.equal(bookingLog.length, 1);
    assert.equal(
      bookingLog[0].body.scheduled_for,
      new Date(Date.parse('2026-12-24T18:00:00+08:00')).toISOString(),
    );
    assert.ok(
      String(bookingLog[0].body.notes).startsWith(
        'Preferred: 2026-12-24T18:00:00+08:00\n',
      ),
    );
  });

  it('a free-text preferred leaves scheduled_for null and keeps the Preferred notes line', async () => {
    const bookingLog: BookingCall[] = [];
    const handler = createDeskHandler({
      env: ENV,
      fetchFn: makeFetch([], bookingLog),
    });
    const res = makeRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-vercel-forwarded-for': '10.0.40.2' },
        body: {
          business: BUSINESS_A,
          action: 'booking',
          booking: {
            name: 'Maria Clara',
            contact: '0917 555 0101',
            service: 'Haircut and color',
            preferred: 'tomorrow 6pm',
          },
        },
      },
      res,
    );
    assert.equal(res.code, 200);
    assert.equal(bookingLog.length, 1);
    assert.equal(bookingLog[0].body.scheduled_for, null);
    assert.equal(
      bookingLog[0].body.notes,
      'Preferred: tomorrow 6pm\nContact: 0917 555 0101',
    );
  });

  it('spoofable x-forwarded-for is ignored for desk throttling', async () => {
    const handler = makeHandler([]);
    let last: MockRes | undefined;
    for (let i = 0; i < 11; i += 1) {
      const res = makeRes();
      await handler(
        {
          method: 'POST',
          headers: {
            'x-vercel-forwarded-for': '10.0.40.10',
            'x-forwarded-for': '10.0.40.11',
          },
          body: {
            business: BUSINESS_A,
            messages: [{ role: 'user', text: `Ping ${i}` }],
          },
        },
        res,
      );
      if (i < 10) assert.equal(res.code, 200);
      last = res;
    }
    assert.equal(last?.code, 429);
    const forwardedOnly = makeRes();
    await handler({ method: 'POST', headers: { 'x-forwarded-for': '10.0.40.11' }, body: { business: BUSINESS_A, messages: [{ role: 'user', text: 'Still here' }] } }, forwardedOnly);
    assert.equal(forwardedOnly.code, 200);
  });
});

describe('GT-306: structured failure logging on the desk surface', () => {
  function captureError() {
    const lines: string[] = [];
    const original = console.error;
    console.error = (...args: unknown[]) => {
      lines.push(args.map((a) => String(a)).join(' '));
    };
    return {
      lines,
      restore: () => {
        console.error = original;
      },
    };
  }

  it('an upstream failure logs [desk-upstream] with model and class, never the visitor message, and answers 200 with the friendly fallback', async () => {
    const cap = captureError();
    try {
      const baseFetch = makeFetch([]);
      const failingFetch: FetchLike = async (url, init) => {
        if (url.includes('generativelanguage.googleapis.com')) {
          return { ok: false, status: 500, json: async () => ({ error: 'x' }) };
        }
        return baseFetch(url, init);
      };
      const handler = createDeskHandler({ env: ENV, fetchFn: failingFetch });
      const res = await postDesk(handler, '10.0.10.1', {
        business: BUSINESS_LOG_SHEET,
        messages: [{ role: 'user', text: 'a visitor secret question' }],
      });
      /* GT-335 F-24: same contract as /api/chat, 200 friendly
         fallback, never a 502 error body. */
      assert.equal(res.code, 200);
      assert.deepEqual(res.body, { reply: UPSTREAM_FALLBACK_REPLY.en });
      assert.ok(!JSON.stringify(res.body).includes('a visitor secret question'));
      const line = cap.lines.find((l) => l.startsWith('[desk-upstream]'));
      assert.ok(line, `expected a [desk-upstream] line, got: ${cap.lines.join(' | ')}`);
      assert.ok(line.includes('model=test-model'));
      assert.ok(line.includes('class=http_500'));
      for (const l of cap.lines) {
        assert.equal(l.includes('a visitor secret question'), false);
      }
    } finally {
      cap.restore();
    }
  });

  it('a sheetless business engaging the no-sheet fallback logs [desk-fallback]', async () => {
    const cap = captureError();
    try {
      const handler = makeHandler([]);
      const res = await postDesk(handler, '10.0.10.2', {
        business: BUSINESS_LOG_EMPTY,
        messages: [{ role: 'user', text: 'How much is a pandesal?' }],
      });
      assert.equal(res.code, 200);
      const line = cap.lines.find((l) => l.startsWith('[desk-fallback]'));
      assert.ok(line, `expected a [desk-fallback] line, got: ${cap.lines.join(' | ')}`);
      assert.ok(line.includes('reason=sheet_unavailable'));
    } finally {
      cap.restore();
    }
  });
});

import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';
import {
  GraphReplyAdapter,
  InMemoryBookingDraftStore,
  InMemoryHistoryStore,
  InMemoryProcessedMessageStore,
  SupabaseBookingDraftStore,
  SupabaseHistoryStore,
  detectBookingIntent,
  expireBookingDrafts,
  isLiveSendEnabled,
  processPageMessage,
  selectReplyAdapter,
  type BookingDraft,
  type ConnectionStore,
  type PageConnection,
} from './_messengerCore';
import { buildBusinessSystemInstruction } from './chat';
import { createMessengerHandler } from './messenger';

/*
  GT-261: Messenger engine phase 2. Everything runs on mocks and
  in-memory stores: no Meta calls, no real tokens, no network. The
  Graph adapter tests inject a fake fetch and assert on the request it
  would have made; nothing here can message a real customer.
*/

function stubStore(
  connection: PageConnection | null,
  token: string | null = null,
): ConnectionStore {
  return {
    findConnectionByPageId: async (pageId) =>
      connection && connection.pageId === pageId ? connection : null,
    getPageAccessToken: async () => token,
  };
}

const CONNECTED: PageConnection = {
  businessId: 'biz-1',
  pageId: 'page-1',
  status: 'connected',
  externalLabel: 'Cafe One',
};

const EVENT = {
  pageId: 'page-1',
  senderId: 'psid-1',
  text: 'Magkano?',
  messageId: 'm1',
  timestamp: 1,
};

/* ------------------------------------------------------------------ */
/* 1. Per-business persona framing                                     */
/* ------------------------------------------------------------------ */

describe('per-business persona framing', () => {
  it('frames the instruction as the business own front desk', () => {
    const instruction = buildBusinessSystemInstruction('PRICEBLOCK', 'Cafe One');
    assert.ok(instruction.includes('front desk assistant of Cafe One'));
    assert.ok(instruction.includes('Cafe One Facebook Page'));
    assert.ok(instruction.includes('PRICEBLOCK'));
    assert.equal(instruction.includes('You are Chatsuki'), false);
    assert.equal(instruction.includes('epimetheus.support@gmail.com'), false);
    assert.equal(instruction.includes('Start a pilot'), false);
  });

  it('falls back to a generic name without blocking', () => {
    const instruction = buildBusinessSystemInstruction('PRICEBLOCK', '   ');
    assert.ok(instruction.includes('front desk assistant of this business'));
  });

  it('the pipeline passes the connection label as the persona name', async () => {
    let seenName: string | undefined = 'unset';
    const outcome = await processPageMessage(EVENT, {
      store: stubStore(CONNECTED),
      adapter: {
        name: 'stub',
        sendText: async () => ({ ok: true, messageId: 'x' }),
      },
      answer: async (_messages, _businessId, businessName) => {
        seenName = businessName;
        return { ok: true, reply: 'hi' };
      },
    });
    assert.equal(outcome.handled, true);
    assert.equal(seenName, 'Cafe One');
  });

  it('grounds through the shared engine with the business persona and its own sheet', async () => {
    const captured = { instruction: '' };
    const fetchFn = async (url: string, init?: { body?: string }) => {
      if (url.includes('/price_sheet_items?')) {
        return {
          ok: true,
          json: async () => [{ name: 'Haircut', price: 350, unit: null }],
        };
      }
      if (url.includes('/businesses?')) {
        return { ok: true, json: async () => [{ name: 'Salon Verde' }] };
      }
      if (url.includes('generativelanguage.googleapis.com')) {
        const parsed = JSON.parse(init?.body ?? '{}') as {
          system_instruction?: { parts?: Array<{ text?: string }> };
        };
        captured.instruction = parsed.system_instruction?.parts?.[0]?.text ?? '';
        return {
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: 'Grounded reply' }] } }],
          }),
        };
      }
      return { ok: false, json: async () => null };
    };
    const outcome = await processPageMessage(EVENT, {
      store: stubStore({
        businessId: 'biz-persona-1',
        pageId: 'page-1',
        status: 'connected',
        externalLabel: null,
      }),
      adapter: {
        name: 'stub',
        sendText: async () => ({ ok: true, messageId: 'x' }),
      },
      env: {
        GEMINI_API_KEY: 'test-key',
        SUPABASE_URL: 'https://example.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
      },
      fetchFn: fetchFn as never,
    });
    assert.equal(outcome.handled, true);
    assert.ok(captured.instruction.includes('front desk assistant of Salon Verde'));
    assert.ok(captured.instruction.includes('- Haircut: ₱350'));
    assert.equal(captured.instruction.includes('You are Chatsuki'), false);
  });

  it('a sheetless business under persona framing still quotes no prices', async () => {
    const captured = { instruction: '' };
    const fetchFn = async (url: string, init?: { body?: string }) => {
      if (url.includes('/price_sheet_items?')) {
        return { ok: true, json: async () => [] };
      }
      if (url.includes('/businesses?')) {
        return { ok: true, json: async () => [{ name: 'Salon Verde' }] };
      }
      if (url.includes('generativelanguage.googleapis.com')) {
        const parsed = JSON.parse(init?.body ?? '{}') as {
          system_instruction?: { parts?: Array<{ text?: string }> };
        };
        captured.instruction = parsed.system_instruction?.parts?.[0]?.text ?? '';
        return {
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: 'Grounded reply' }] } }],
          }),
        };
      }
      return { ok: false, json: async () => null };
    };
    const outcome = await processPageMessage(EVENT, {
      store: stubStore({
        businessId: 'biz-persona-2',
        pageId: 'page-1',
        status: 'connected',
        externalLabel: null,
      }),
      adapter: {
        name: 'stub',
        sendText: async () => ({ ok: true, messageId: 'x' }),
      },
      env: {
        GEMINI_API_KEY: 'test-key',
        SUPABASE_URL: 'https://example.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
      },
      fetchFn: fetchFn as never,
    });
    assert.equal(outcome.handled, true);
    assert.ok(captured.instruction.includes('front desk assistant of Salon Verde'));
    assert.ok(captured.instruction.includes('has not published a price sheet'));
    assert.ok(captured.instruction.includes('Do not quote any price'));
  });
});

/* ------------------------------------------------------------------ */
/* 2. Per-PSID conversation history                                    */
/* ------------------------------------------------------------------ */

describe('InMemoryHistoryStore', () => {
  it('keeps threads separate per page and per sender, capped at 12', async () => {
    const store = new InMemoryHistoryStore();
    await store.append('page-1', 'psid-1', [{ role: 'user', text: 'one' }]);
    await store.append('page-1', 'psid-2', [{ role: 'user', text: 'other' }]);
    await store.append('page-2', 'psid-1', [{ role: 'user', text: 'elsewhere' }]);
    assert.deepEqual(await store.load('page-1', 'psid-1'), [
      { role: 'user', text: 'one' },
    ]);
    assert.deepEqual(await store.load('page-1', 'psid-2'), [
      { role: 'user', text: 'other' },
    ]);
    for (let i = 0; i < 20; i += 1) {
      await store.append('page-1', 'psid-1', [
        { role: 'model', text: `reply-${i}` },
      ]);
    }
    const capped = await store.load('page-1', 'psid-1');
    assert.equal(capped.length, 12);
    assert.equal(capped[capped.length - 1].text, 'reply-19');
  });
});

describe('pipeline with a history store', () => {
  it('answers with prior turns and records the new exchange', async () => {
    const historyStore = new InMemoryHistoryStore();
    await historyStore.append('page-1', 'psid-1', [
      { role: 'user', text: 'Hello po' },
      { role: 'model', text: 'Hi! How can I help?' },
    ]);
    let seen: string[] = [];
    const outcome = await processPageMessage(EVENT, {
      store: stubStore(CONNECTED),
      adapter: {
        name: 'stub',
        sendText: async () => ({ ok: true, messageId: 'x' }),
      },
      historyStore,
      answer: async (messages) => {
        seen = messages.map((m) => `${m.role}:${m.text}`);
        return { ok: true, reply: '350 po.' };
      },
    });
    assert.equal(outcome.handled, true);
    assert.deepEqual(seen, [
      'user:Hello po',
      'model:Hi! How can I help?',
      'user:Magkano?',
    ]);
    assert.deepEqual(await historyStore.load('page-1', 'psid-1'), [
      { role: 'user', text: 'Hello po' },
      { role: 'model', text: 'Hi! How can I help?' },
      { role: 'user', text: 'Magkano?' },
      { role: 'model', text: '350 po.' },
    ]);
  });

  it('keeps working statelessly when no history store is injected', async () => {
    let seenCount = -1;
    const outcome = await processPageMessage(EVENT, {
      store: stubStore(CONNECTED),
      adapter: {
        name: 'stub',
        sendText: async () => ({ ok: true, messageId: 'x' }),
      },
      answer: async (messages) => {
        seenCount = messages.length;
        return { ok: true, reply: 'hi' };
      },
    });
    assert.equal(outcome.handled, true);
    assert.equal(seenCount, 1);
  });
});

describe('SupabaseHistoryStore', () => {
  const ENV = {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
  };

  it('loads newest-first rows back into conversation order', async () => {
    const store = new SupabaseHistoryStore(ENV, async (url: string) => {
      assert.ok(url.includes('/messenger_conversation_history?'));
      assert.ok(url.includes('page_id=eq.page-1'));
      assert.ok(url.includes('psid=eq.psid-1'));
      return {
        ok: true,
        json: async () => [
          { role: 'model', text: 'second' },
          { role: 'user', text: 'first' },
          { role: 'system', text: 'skip me' },
        ],
      };
    });
    assert.deepEqual(await store.load('page-1', 'psid-1'), [
      { role: 'user', text: 'first' },
      { role: 'model', text: 'second' },
    ]);
  });

  it('appends rows and fails soft on errors', async () => {
    let postedBody = '';
    const store = new SupabaseHistoryStore(
      ENV,
      async (_url: string, init?: { body?: string }) => {
        postedBody = init?.body ?? '';
        return { ok: true, json: async () => null };
      },
    );
    assert.equal(
      await store.append('page-1', 'psid-1', [{ role: 'user', text: 'hi' }]),
      true,
    );
    assert.ok(postedBody.includes('"page_id":"page-1"'));
    assert.ok(postedBody.includes('"psid":"psid-1"'));

    const failing = new SupabaseHistoryStore(ENV, async () => ({
      ok: false,
      json: async () => null,
    }));
    assert.deepEqual(await failing.load('page-1', 'psid-1'), []);
    assert.equal(
      await failing.append('page-1', 'psid-1', [{ role: 'user', text: 'hi' }]),
      false,
    );
    assert.equal(SupabaseHistoryStore.fromEnv({}, async () => ({
      ok: true,
      json: async () => null,
    })), null);
  });
});

/* ------------------------------------------------------------------ */
/* 3. Booking draft writes                                             */
/* ------------------------------------------------------------------ */

describe('detectBookingIntent', () => {
  it('detects a clear booking with a date or time', () => {
    const intent = detectBookingIntent('I want to book a haircut tomorrow at 3pm');
    assert.ok(intent);
    assert.equal(intent.serviceName, 'haircut');
    assert.match(intent.requestedForText, /tomorrow/i);
    assert.ok(detectBookingIntent('Pa-book po sa Saturday, 10am'));
    assert.ok(detectBookingIntent('Can I make an appointment on December 5?'));
  });

  it('creates nothing for ambiguous or non-booking messages', () => {
    assert.equal(detectBookingIntent('I want to book a haircut'), null);
    assert.equal(detectBookingIntent('Magkano ang haircut?'), null);
    assert.equal(detectBookingIntent('What time do you open tomorrow?'), null);
    assert.equal(detectBookingIntent('See you tomorrow!'), null);
  });
});

describe('booking drafts through the pipeline', () => {
  it('writes one draft, status draft, with a hold deadline', async () => {
    const bookingStore = new InMemoryBookingDraftStore(() => 1_000_000);
    const outcome = await processPageMessage(
      { ...EVENT, text: 'I want to book a haircut tomorrow at 3pm' },
      {
        store: stubStore(CONNECTED),
        adapter: {
          name: 'stub',
          sendText: async () => ({ ok: true, messageId: 'x' }),
        },
        bookingStore,
        now: () => 1_000_000,
        answer: async () => ({ ok: true, reply: 'Noted po.' }),
      },
    );
    assert.equal(outcome.handled, true);
    if (outcome.handled) assert.equal(outcome.bookingDraftId, 'draft-1');
    assert.equal(bookingStore.drafts.length, 1);
    const draft = bookingStore.drafts[0];
    assert.equal(draft.status, 'draft');
    assert.equal(draft.businessId, 'biz-1');
    assert.equal(draft.serviceName, 'haircut');
    assert.equal(
      draft.holdExpiresAt,
      new Date(1_000_000 + 30 * 60_000).toISOString(),
    );
  });

  it('writes no draft for an ambiguous message', async () => {
    const bookingStore = new InMemoryBookingDraftStore();
    const outcome = await processPageMessage(
      { ...EVENT, text: 'I want to book something soon' },
      {
        store: stubStore(CONNECTED),
        adapter: {
          name: 'stub',
          sendText: async () => ({ ok: true, messageId: 'x' }),
        },
        bookingStore,
        answer: async () => ({ ok: true, reply: 'Sure po, when?' }),
      },
    );
    assert.equal(outcome.handled, true);
    if (outcome.handled) assert.equal(outcome.bookingDraftId, null);
    assert.equal(bookingStore.drafts.length, 0);
  });

  it('a failing draft store never un-answers the customer', async () => {
    const outcome = await processPageMessage(
      { ...EVENT, text: 'Book a haircut tomorrow at 3pm please' },
      {
        store: stubStore(CONNECTED),
        adapter: {
          name: 'stub',
          sendText: async () => ({ ok: true, messageId: 'x' }),
        },
        bookingStore: {
          createDraft: async () => {
            throw new Error('db down');
          },
        },
        answer: async () => ({ ok: true, reply: 'Noted po.' }),
      },
    );
    assert.equal(outcome.handled, true);
    if (outcome.handled) assert.equal(outcome.bookingDraftId, null);
  });
});

describe('SupabaseBookingDraftStore', () => {
  it('inserts a draft row and maps the created booking', async () => {
    let posted: Record<string, unknown> = {};
    const store = new SupabaseBookingDraftStore(
      {
        SUPABASE_URL: 'https://example.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
      },
      async (url: string, init?: { body?: string }) => {
        assert.ok(url.endsWith('/rest/v1/bookings'));
        posted = JSON.parse(init?.body ?? '{}') as Record<string, unknown>;
        return {
          ok: true,
          json: async () => [{ id: 'bk-1', created_at: '2026-11-30T00:00:00Z' }],
        };
      },
    );
    const draft = await store.createDraft({
      businessId: 'biz-1',
      pageId: 'page-1',
      senderId: 'psid-1',
      serviceName: 'Haircut',
      requestedForText: 'tomorrow',
      sourceText: 'Book a haircut tomorrow',
      holdExpiresAt: '2026-11-30T01:00:00Z',
    });
    assert.equal(posted.status, 'draft');
    assert.equal(posted.source, 'messenger');
    assert.equal(posted.messenger_psid, 'psid-1');
    assert.equal(draft?.id, 'bk-1');
    assert.equal(draft?.status, 'draft');
  });
});

/* ------------------------------------------------------------------ */
/* 4. Hold expiry                                                      */
/* ------------------------------------------------------------------ */

describe('expireBookingDrafts', () => {
  const base: BookingDraft = {
    id: 'd1',
    businessId: 'biz-1',
    pageId: 'page-1',
    senderId: 'psid-1',
    serviceName: 'Haircut',
    requestedForText: 'tomorrow',
    sourceText: 'Book a haircut tomorrow',
    status: 'draft',
    createdAt: '2026-11-30T00:00:00Z',
    holdExpiresAt: '2026-11-30T01:00:00Z',
  };

  it('expires drafts past the hold deadline and keeps the rest', () => {
    const later: BookingDraft = {
      ...base,
      id: 'd2',
      holdExpiresAt: '2026-11-30T03:00:00Z',
    };
    const done: BookingDraft = { ...base, id: 'd3', status: 'expired' };
    const { expired, remaining } = expireBookingDrafts(
      [base, later, done],
      new Date('2026-11-30T02:00:00Z'),
    );
    assert.equal(expired.length, 1);
    assert.equal(expired[0].id, 'd1');
    assert.equal(expired[0].status, 'expired');
    assert.deepEqual(
      remaining.map((d) => d.id),
      ['d2', 'd3'],
    );
  });

  it('is pure: inputs are not mutated', () => {
    const drafts = [{ ...base }];
    expireBookingDrafts(drafts, Date.parse('2026-11-30T02:00:00Z'));
    assert.equal(drafts[0].status, 'draft');
  });
});

/* ------------------------------------------------------------------ */
/* 5. Real Graph ReplyAdapter behind the double flag                   */
/* ------------------------------------------------------------------ */

describe('GraphReplyAdapter', () => {
  it('posts to the Page messages endpoint with the token, using mocked fetch', async () => {
    let seenUrl = '';
    let seenInit: { headers?: Record<string, string>; body?: string } = {};
    const adapter = new GraphReplyAdapter(async (url: string, init?: object) => {
      seenUrl = url;
      seenInit = init as typeof seenInit;
      return { ok: true, json: async () => ({ message_id: 'mid-99' }) };
    });
    const result = await adapter.sendText({
      pageId: 'page-1',
      recipientId: 'psid-1',
      text: 'Hello po',
      accessToken: 'tok-test',
    });
    assert.equal(result.ok, true);
    assert.equal(result.messageId, 'mid-99');
    assert.equal(seenUrl, 'https://graph.facebook.com/v21.0/page-1/messages');
    assert.equal(seenInit.headers?.Authorization, 'Bearer tok-test');
    const body = JSON.parse(seenInit.body ?? '{}') as {
      recipient?: { id?: string };
      message?: { text?: string };
    };
    assert.equal(body.recipient?.id, 'psid-1');
    assert.equal(body.message?.text, 'Hello po');
  });

  it('fails cleanly without a token and on a Graph error', async () => {
    const noFetch = new GraphReplyAdapter(async () => {
      throw new Error('must not be called');
    });
    assert.deepEqual(
      await noFetch.sendText({
        pageId: 'page-1',
        recipientId: 'psid-1',
        text: 'hi',
        accessToken: null,
      }),
      { ok: false, messageId: null, error: 'missing_access_token' },
    );
    const failing = new GraphReplyAdapter(async () => ({
      ok: false,
      status: 400,
      json: async () => ({}),
    }));
    const result = await failing.sendText({
      pageId: 'page-1',
      recipientId: 'psid-1',
      text: 'hi',
      accessToken: 'tok-test',
    });
    assert.equal(result.ok, false);
    assert.equal(result.error, 'graph_http_400');
  });
});

describe('live send flag gate', () => {
  it('needs both flags exactly "true"', () => {
    assert.equal(isLiveSendEnabled({}), false);
    assert.equal(isLiveSendEnabled({ MESSENGER_ENGINE_ENABLED: 'true' }), false);
    assert.equal(isLiveSendEnabled({ MESSENGER_LIVE_SEND: 'true' }), false);
    assert.equal(
      isLiveSendEnabled({
        MESSENGER_ENGINE_ENABLED: 'true',
        MESSENGER_LIVE_SEND: 'yes',
      }),
      false,
    );
    assert.equal(
      isLiveSendEnabled({
        MESSENGER_ENGINE_ENABLED: 'true',
        MESSENGER_LIVE_SEND: 'true',
      }),
      true,
    );
  });

  it('selectReplyAdapter defaults to dry-run and picks graph only under the gate', () => {
    const fetchFn = async () => ({ ok: true, json: async () => ({}) });
    assert.equal(selectReplyAdapter({}, fetchFn).name, 'dry-run');
    assert.equal(
      selectReplyAdapter({ MESSENGER_ENGINE_ENABLED: 'true' }, fetchFn).name,
      'dry-run',
    );
    assert.equal(
      selectReplyAdapter(
        { MESSENGER_ENGINE_ENABLED: 'true', MESSENGER_LIVE_SEND: 'true' },
        fetchFn,
      ).name,
      'graph',
    );
  });

  it('the handler sends through the Graph adapter only with both flags on', async () => {
    const graphCalls: string[] = [];
    const fetchFn = async (url: string) => {
      if (url.includes('graph.facebook.com')) {
        graphCalls.push(url);
        return { ok: true, json: async () => ({ message_id: 'mid-1' }) };
      }
      if (url.includes('/price_sheet_items?')) {
        return {
          ok: true,
          json: async () => [{ name: 'Haircut', price: 350, unit: null }],
        };
      }
      if (url.includes('generativelanguage.googleapis.com')) {
        return {
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: 'Hi po' }] } }],
          }),
        };
      }
      return { ok: false, json: async () => null };
    };
    const payload = {
      object: 'page',
      entry: [
        {
          id: 'page-1',
          messaging: [
            {
              sender: { id: 'psid-1' },
              timestamp: 1,
              message: { mid: 'm1', text: 'Hello' },
            },
          ],
        },
      ],
    };
    const makeRes = () => {
      const res = {
        statusCode: 0,
        payload: null as unknown,
        status(code: number) {
          res.statusCode = code;
          return res;
        },
        json(body: unknown) {
          res.payload = body;
        },
        send() {},
      };
      return res;
    };
    const baseEnv = {
      MESSENGER_ENGINE_ENABLED: 'true',
      META_APP_SECRET: 'app-secret',
      META_WEBHOOK_VERIFY_TOKEN: 'verify-me',
      GEMINI_API_KEY: 'test-key',
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
    };
    const store = stubStore(CONNECTED, 'tok-test');

    /* GT-303: the engine now fails closed (503) when enabled without
       META_APP_SECRET, so this test signs its payloads with the
       configured secret instead of relying on the old stub mode. */
    const raw = JSON.stringify(payload);
    const signedReq = {
      method: 'POST',
      headers: {
        'x-hub-signature-256':
          'sha256=' + createHmac('sha256', 'app-secret').update(raw).digest('hex'),
      },
      body: payload,
      rawBody: raw,
    };
    const liveHandler = createMessengerHandler({
      env: { ...baseEnv, MESSENGER_LIVE_SEND: 'true' },
      fetchFn: fetchFn as never,
      store,
    });
    const liveRes = makeRes();
    await liveHandler(signedReq, liveRes);
    assert.equal(liveRes.statusCode, 200);
    assert.equal(graphCalls.length, 1);

    const dryHandler = createMessengerHandler({
      env: baseEnv,
      fetchFn: fetchFn as never,
      store,
    });
    const dryRes = makeRes();
    await dryHandler(signedReq, dryRes);
    assert.equal(dryRes.statusCode, 200);
    assert.equal(graphCalls.length, 1);
  });
});

/* ------------------------------------------------------------------ */
/* 8. GT-316: duplicate delivery dedupe                                */
/* ------------------------------------------------------------------ */

describe('GT-316 duplicate deliveries through the pipeline', () => {
  it('the same mid delivered twice produces one reply and one booking draft', async () => {
    const bookingStore = new InMemoryBookingDraftStore(() => 1_000_000);
    const dedupeStore = new InMemoryProcessedMessageStore();
    const sends: string[] = [];
    let answers = 0;
    const deps = {
      store: stubStore(CONNECTED),
      adapter: {
        name: 'stub',
        sendText: async (input: { text: string }) => {
          sends.push(input.text);
          return { ok: true, messageId: 'x' };
        },
      },
      bookingStore,
      dedupeStore,
      now: () => 1_000_000,
      answer: async () => {
        answers += 1;
        return { ok: true, reply: 'Noted po.' } as const;
      },
    };
    const event = {
      ...EVENT,
      text: 'I want to book a haircut tomorrow at 3pm',
      messageId: 'mid-dup-1',
    };

    const first = await processPageMessage(event, deps);
    assert.equal(first.handled, true);
    if (first.handled) assert.equal(first.bookingDraftId, 'draft-1');

    const second = await processPageMessage(event, deps);
    assert.deepEqual(second, { handled: false, reason: 'duplicate_delivery' });

    assert.equal(answers, 1);
    assert.equal(sends.length, 1);
    assert.equal(bookingStore.drafts.length, 1);
  });

  it('a different mid from the same sender is a new message, not a duplicate', async () => {
    const dedupeStore = new InMemoryProcessedMessageStore();
    const deps = {
      store: stubStore(CONNECTED),
      adapter: {
        name: 'stub',
        sendText: async () => ({ ok: true, messageId: 'x' }),
      },
      dedupeStore,
      answer: async () => ({ ok: true, reply: 'hi' } as const),
    };
    assert.equal(
      (await processPageMessage({ ...EVENT, messageId: 'mid-a' }, deps)).handled,
      true,
    );
    assert.equal(
      (await processPageMessage({ ...EVENT, messageId: 'mid-b' }, deps)).handled,
      true,
    );
    assert.equal(
      (await processPageMessage({ ...EVENT, messageId: 'mid-a' }, deps)).handled,
      false,
    );
  });
});

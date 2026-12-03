import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { describe, it } from 'node:test';
import {
  DryRunReplyAdapter,
  SupabaseConnectionStore,
  isDryRun,
  isMessengerEnabled,
  parseWebhookPayload,
  processPageMessage,
  verifyPayloadSignature,
  verifyWebhookSubscription,
  type ConnectionStore,
  type PageConnection,
} from './messenger-core';
import { createMessengerHandler } from './messenger';

/*
  GT-260: the Phase D Messenger engine. Everything here runs on mocks:
  no Meta calls, no real tokens, no network. The pipeline tests prove
  the per-business grounding runs through the shared api/chat engine,
  and the handler tests prove the flag-off default cannot change
  production behavior.
*/

describe('parseWebhookPayload', () => {
  it('extracts customer text messages and skips echoes and receipts', () => {
    const events = parseWebhookPayload({
      object: 'page',
      entry: [
        {
          id: 'page-1',
          messaging: [
            {
              sender: { id: 'psid-1' },
              timestamp: 111,
              message: { mid: 'm1', text: 'Magkano ang haircut?' },
            },
            {
              sender: { id: 'page-1' },
              timestamp: 112,
              message: { mid: 'm2', text: 'own reply', is_echo: true },
            },
            { sender: { id: 'psid-1' }, delivery: { mids: ['m0'] } },
            { sender: { id: 'psid-1' }, read: { watermark: 100 } },
            {
              sender: { id: 'psid-1' },
              postback: { payload: 'GET_STARTED' },
            },
            {
              sender: { id: 'psid-2' },
              timestamp: 113,
              message: { mid: 'm3', text: '   ' },
            },
          ],
        },
        {
          id: 'page-2',
          messaging: [
            {
              sender: { id: 'psid-9' },
              timestamp: 114,
              message: { mid: 'm4', text: 'Hello' },
            },
          ],
        },
      ],
    });
    assert.equal(events.length, 2);
    assert.deepEqual(events[0], {
      pageId: 'page-1',
      senderId: 'psid-1',
      text: 'Magkano ang haircut?',
      messageId: 'm1',
      timestamp: 111,
    });
    assert.equal(events[1].pageId, 'page-2');
  });

  it('returns an empty list for malformed bodies', () => {
    assert.deepEqual(parseWebhookPayload(null), []);
    assert.deepEqual(parseWebhookPayload('nope'), []);
    assert.deepEqual(parseWebhookPayload({ entry: 'x' }), []);
    assert.deepEqual(parseWebhookPayload({}), []);
  });
});

describe('verifyWebhookSubscription', () => {
  const query = {
    'hub.mode': 'subscribe',
    'hub.verify_token': 'token-abc',
    'hub.challenge': 'challenge-123',
  };

  it('returns the challenge on a token match', () => {
    assert.equal(verifyWebhookSubscription(query, 'token-abc'), 'challenge-123');
  });

  it('rejects a wrong token, a wrong mode, and an unconfigured token', () => {
    assert.equal(verifyWebhookSubscription(query, 'other'), null);
    assert.equal(
      verifyWebhookSubscription({ ...query, 'hub.mode': 'unsubscribe' }, 'token-abc'),
      null,
    );
    assert.equal(verifyWebhookSubscription(query, undefined), null);
    assert.equal(verifyWebhookSubscription(query, ''), null);
  });
});

describe('verifyPayloadSignature', () => {
  const body = '{"object":"page","entry":[]}';
  const secret = 'test-secret';
  const good =
    'sha256=' + createHmac('sha256', secret).update(body).digest('hex');

  it('is not_configured without an app secret', () => {
    assert.equal(verifyPayloadSignature(body, good, undefined), 'not_configured');
  });

  it('verifies a correct HMAC and rejects wrong or missing signatures', () => {
    assert.equal(verifyPayloadSignature(body, good, secret), 'verified');
    assert.equal(verifyPayloadSignature(body, 'sha256=00ff', secret), 'invalid');
    assert.equal(verifyPayloadSignature(body, undefined, secret), 'invalid');
    assert.equal(verifyPayloadSignature(body, good, 'other-secret'), 'invalid');
  });
});

describe('feature flag defaults', () => {
  it('the engine is off unless explicitly enabled, dry-run unless disabled', () => {
    assert.equal(isMessengerEnabled({}), false);
    assert.equal(isMessengerEnabled({ MESSENGER_ENGINE_ENABLED: 'yes' }), false);
    assert.equal(isMessengerEnabled({ MESSENGER_ENGINE_ENABLED: 'true' }), true);
    assert.equal(isDryRun({}), true);
    assert.equal(isDryRun({ MESSENGER_DRY_RUN: 'true' }), true);
    assert.equal(isDryRun({ MESSENGER_DRY_RUN: 'false' }), false);
  });
});

describe('DryRunReplyAdapter', () => {
  it('records sends with synthetic ids and never needs a token', async () => {
    const adapter = new DryRunReplyAdapter();
    const first = await adapter.sendText({
      pageId: 'page-1',
      recipientId: 'psid-1',
      text: 'Hello po',
      accessToken: null,
    });
    assert.equal(first.ok, true);
    assert.equal(first.messageId, 'dry-run-1');
    assert.equal(adapter.sent.length, 1);
    assert.equal(adapter.sent[0].text, 'Hello po');
  });
});

function fakeStoreFetch(routes: Record<string, { ok: boolean; body: unknown }>) {
  return async (url: string) => {
    for (const [prefix, route] of Object.entries(routes)) {
      if (url.includes(prefix)) {
        return { ok: route.ok, json: async () => route.body };
      }
    }
    return { ok: false, json: async () => null };
  };
}

const STORE_ENV = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
};

describe('SupabaseConnectionStore', () => {
  it('maps a connections row to a PageConnection', async () => {
    const store = new SupabaseConnectionStore(
      STORE_ENV,
      fakeStoreFetch({
        '/connections?': {
          ok: true,
          body: [
            {
              business_id: 'biz-7',
              external_id: 'page-7',
              status: 'connected',
              external_label: 'Cafe Seven',
            },
          ],
        },
      }),
    );
    const found = await store.findConnectionByPageId('page-7');
    assert.deepEqual(found, {
      businessId: 'biz-7',
      pageId: 'page-7',
      status: 'connected',
      externalLabel: 'Cafe Seven',
    });
  });

  it('returns null when the lookup fails or finds nothing', async () => {
    const failing = new SupabaseConnectionStore(STORE_ENV, fakeStoreFetch({}));
    assert.equal(await failing.findConnectionByPageId('page-x'), null);
    const empty = new SupabaseConnectionStore(
      STORE_ENV,
      fakeStoreFetch({ '/connections?': { ok: true, body: [] } }),
    );
    assert.equal(await empty.findConnectionByPageId('page-x'), null);
  });

  it('reads the token through the RPC and treats empty as null', async () => {
    const withToken = new SupabaseConnectionStore(
      STORE_ENV,
      fakeStoreFetch({ '/rpc/get_connection_token': { ok: true, body: 'tok-123' } }),
    );
    assert.equal(await withToken.getPageAccessToken('biz-7'), 'tok-123');
    const without = new SupabaseConnectionStore(
      STORE_ENV,
      fakeStoreFetch({ '/rpc/get_connection_token': { ok: true, body: null } }),
    );
    assert.equal(await without.getPageAccessToken('biz-7'), null);
  });

  it('fromEnv refuses to build without a URL or service key', () => {
    assert.equal(SupabaseConnectionStore.fromEnv({}, fakeStoreFetch({})), null);
    assert.equal(
      SupabaseConnectionStore.fromEnv({ SUPABASE_URL: STORE_ENV.SUPABASE_URL }, fakeStoreFetch({})),
      null,
    );
    assert.ok(SupabaseConnectionStore.fromEnv(STORE_ENV, fakeStoreFetch({})));
  });
});

/* A store stub for pipeline tests. */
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

const EVENT = {
  pageId: 'page-1',
  senderId: 'psid-1',
  text: 'Magkano?',
  messageId: 'm1',
  timestamp: 1,
};

describe('processPageMessage', () => {
  it('does not answer for an unknown page', async () => {
    const adapter = new DryRunReplyAdapter();
    const outcome = await processPageMessage(EVENT, {
      store: stubStore(null),
      adapter,
      answer: async () => ({ ok: true, reply: 'x' }),
    });
    assert.deepEqual(outcome, { handled: false, reason: 'unknown_page' });
    assert.equal(adapter.sent.length, 0);
  });

  it('does not answer for a page that is not connected', async () => {
    const adapter = new DryRunReplyAdapter();
    const outcome = await processPageMessage(EVENT, {
      store: stubStore({
        businessId: 'biz-1',
        pageId: 'page-1',
        status: 'disconnected',
        externalLabel: null,
      }),
      adapter,
      answer: async () => ({ ok: true, reply: 'x' }),
    });
    assert.deepEqual(outcome, { handled: false, reason: 'page_not_connected' });
    assert.equal(adapter.sent.length, 0);
  });

  it('sends the grounded reply through the adapter on the happy path', async () => {
    const adapter = new DryRunReplyAdapter();
    let answeredFor = '';
    const outcome = await processPageMessage(EVENT, {
      store: stubStore(
        {
          businessId: 'biz-1',
          pageId: 'page-1',
          status: 'connected',
          externalLabel: 'Cafe One',
        },
        'tok-xyz',
      ),
      adapter,
      answer: async (messages, businessId) => {
        answeredFor = businessId;
        assert.equal(messages[0].text, 'Magkano?');
        return { ok: true, reply: 'Ang haircut po ay 350 pesos.' };
      },
    });
    assert.equal(answeredFor, 'biz-1');
    assert.equal(outcome.handled, true);
    if (outcome.handled) {
      assert.equal(outcome.businessId, 'biz-1');
      assert.equal(outcome.messageId, 'dry-run-1');
    }
    assert.equal(adapter.sent.length, 1);
    assert.equal(adapter.sent[0].recipientId, 'psid-1');
    assert.equal(adapter.sent[0].accessToken, 'tok-xyz');
  });

  it('reports answer and send failures without sending anything wrong', async () => {
    const adapter = new DryRunReplyAdapter();
    const connected = stubStore({
      businessId: 'biz-1',
      pageId: 'page-1',
      status: 'connected',
      externalLabel: null,
    });
    const failed = await processPageMessage(EVENT, {
      store: connected,
      adapter,
      answer: async () => ({ ok: false, error: 'upstream' as const }),
    });
    assert.deepEqual(failed, {
      handled: false,
      reason: 'answer_failed',
      detail: 'upstream',
    });
    assert.equal(adapter.sent.length, 0);

    const brokenAdapter = {
      name: 'broken',
      sendText: async () => ({ ok: false, messageId: null, error: 'boom' }),
    };
    const sendFailed = await processPageMessage(EVENT, {
      store: connected,
      adapter: brokenAdapter,
      answer: async () => ({ ok: true, reply: 'hi' }),
    });
    assert.deepEqual(sendFailed, {
      handled: false,
      reason: 'send_failed',
      detail: 'boom',
    });
  });

  it('treats whitespace-only text as an empty message', async () => {
    const outcome = await processPageMessage(
      { ...EVENT, text: '   ' },
      {
        store: stubStore({
          businessId: 'biz-1',
          pageId: 'page-1',
          status: 'connected',
          externalLabel: null,
        }),
        adapter: new DryRunReplyAdapter(),
        answer: async () => ({ ok: true, reply: 'x' }),
      },
    );
    assert.deepEqual(outcome, { handled: false, reason: 'empty_message' });
  });
});

describe('pipeline grounding through the shared chat engine', () => {
  function engineFetch(captured: { instruction: string }, sheet: unknown) {
    return async (url: string, init?: { body?: string }) => {
      if (url.includes('/price_sheet_items?')) {
        return { ok: true, json: async () => sheet };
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
  }

  const ENGINE_ENV = {
    GEMINI_API_KEY: 'test-key',
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
  };

  it('grounds on the receiving business sheet, not the Chatsuki static sheet', async () => {
    const captured = { instruction: '' };
    const adapter = new DryRunReplyAdapter();
    const outcome = await processPageMessage(EVENT, {
      store: stubStore({
        businessId: 'biz-ground-1',
        pageId: 'page-1',
        status: 'connected',
        externalLabel: null,
      }),
      adapter,
      env: ENGINE_ENV,
      fetchFn: engineFetch(captured, [
        { name: 'Haircut', price: 350, unit: 'per head' },
      ]) as never,
    });
    assert.equal(outcome.handled, true);
    assert.ok(captured.instruction.includes('- Haircut: ₱350 per head'));
    assert.equal(
      captured.instruction.includes('pilot setup 5,500 pesos one time in total'),
      false,
    );
    assert.equal(adapter.sent[0].text, 'Grounded reply');
  });

  it('a business with no sheet gets the no-prices block, never invented prices', async () => {
    const captured = { instruction: '' };
    const outcome = await processPageMessage(EVENT, {
      store: stubStore({
        businessId: 'biz-ground-2',
        pageId: 'page-1',
        status: 'connected',
        externalLabel: null,
      }),
      adapter: new DryRunReplyAdapter(),
      env: ENGINE_ENV,
      fetchFn: engineFetch(captured, []) as never,
    });
    assert.equal(outcome.handled, true);
    assert.ok(captured.instruction.includes('has not published a price sheet'));
    assert.ok(captured.instruction.includes('Do not quote any price'));
  });
});

/* ------------------------------------------------------------------ */
/* The webhook handler                                                 */
/* ------------------------------------------------------------------ */

interface MockRes {
  statusCode: number;
  payload: unknown;
  sentText: string | null;
  status: (code: number) => MockRes;
  json: (body: unknown) => void;
  send: (body: string) => void;
}

function mockRes(): MockRes {
  const res: MockRes = {
    statusCode: 0,
    payload: null,
    sentText: null,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(body: unknown) {
      res.payload = body;
    },
    send(body: string) {
      res.sentText = body;
    },
  };
  return res;
}

const ENABLED_ENV = {
  MESSENGER_ENGINE_ENABLED: 'true',
  META_WEBHOOK_VERIFY_TOKEN: 'verify-me',
  GEMINI_API_KEY: 'test-key',
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
};

const PAGE_PAYLOAD = {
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

describe('createMessengerHandler', () => {
  it('answers 404 for everything while the flag is off', async () => {
    const handler = createMessengerHandler({ env: {} });
    const getRes = mockRes();
    await handler(
      {
        method: 'GET',
        headers: {},
        query: {
          'hub.mode': 'subscribe',
          'hub.verify_token': 'verify-me',
          'hub.challenge': 'c1',
        },
      },
      getRes,
    );
    assert.equal(getRes.statusCode, 404);
    const postRes = mockRes();
    await handler({ method: 'POST', headers: {}, body: PAGE_PAYLOAD }, postRes);
    assert.equal(postRes.statusCode, 404);
  });

  it('answers the GET handshake with the raw challenge', async () => {
    const handler = createMessengerHandler({ env: ENABLED_ENV });
    const res = mockRes();
    await handler(
      {
        method: 'GET',
        headers: {},
        query: {
          'hub.mode': 'subscribe',
          'hub.verify_token': 'verify-me',
          'hub.challenge': 'challenge-9',
        },
      },
      res,
    );
    assert.equal(res.statusCode, 200);
    assert.equal(res.sentText, 'challenge-9');

    const bad = mockRes();
    await handler(
      {
        method: 'GET',
        headers: {},
        query: {
          'hub.mode': 'subscribe',
          'hub.verify_token': 'wrong',
          'hub.challenge': 'challenge-9',
        },
      },
      bad,
    );
    assert.equal(bad.statusCode, 403);
  });

  it('processes a POST payload end to end in dry-run', async () => {
    const adapter = new DryRunReplyAdapter();
    const fetchFn = async (url: string) => {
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
    const handler = createMessengerHandler({
      env: { ...ENABLED_ENV, META_APP_SECRET: 'app-secret' },
      fetchFn: fetchFn as never,
      store: stubStore({
        businessId: 'biz-handler-1',
        pageId: 'page-1',
        status: 'connected',
        externalLabel: null,
      }),
      adapter,
    });
    const res = mockRes();
    const raw = JSON.stringify(PAGE_PAYLOAD);
    const sig =
      'sha256=' + createHmac('sha256', 'app-secret').update(raw).digest('hex');
    await handler(
      { method: 'POST', headers: { 'x-hub-signature-256': sig }, body: PAGE_PAYLOAD, rawBody: raw },
      res,
    );
    assert.equal(res.statusCode, 200);
    const payload = res.payload as { processed: number; outcomes: unknown[] };
    assert.equal(payload.processed, 1);
    assert.deepEqual(payload.outcomes, [{ handled: true, businessId: 'biz-handler-1' }]);
    assert.equal(adapter.sent.length, 1);
    assert.equal(adapter.sent[0].text, 'Hi po');
  });

  it('rejects a bad payload signature when the app secret is set', async () => {
    const raw = JSON.stringify(PAGE_PAYLOAD);
    const handler = createMessengerHandler({
      env: { ...ENABLED_ENV, META_APP_SECRET: 'app-secret' },
      store: stubStore(null),
      adapter: new DryRunReplyAdapter(),
    });
    const bad = mockRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-hub-signature-256': 'sha256=deadbeef' },
        body: PAGE_PAYLOAD,
        rawBody: raw,
      },
      bad,
    );
    assert.equal(bad.statusCode, 401);

    const goodSig =
      'sha256=' + createHmac('sha256', 'app-secret').update(raw).digest('hex');
    const good = mockRes();
    await handler(
      {
        method: 'POST',
        headers: { 'x-hub-signature-256': goodSig },
        body: PAGE_PAYLOAD,
        rawBody: raw,
      },
      good,
    );
    assert.equal(good.statusCode, 200);
  });

  it('refuses a non-dry-run POST honestly: no real adapter exists yet', async () => {
    const handler = createMessengerHandler({
      env: { ...ENABLED_ENV, MESSENGER_DRY_RUN: 'false', META_APP_SECRET: 'app-secret' },
      store: stubStore(null),
    });
    const res = mockRes();
    const raw = JSON.stringify(PAGE_PAYLOAD);
    const sig =
      'sha256=' + createHmac('sha256', 'app-secret').update(raw).digest('hex');
    await handler(
      { method: 'POST', headers: { 'x-hub-signature-256': sig }, body: PAGE_PAYLOAD, rawBody: raw },
      res,
    );
    assert.equal(res.statusCode, 503);
    assert.deepEqual(res.payload, { error: 'real_adapter_not_implemented' });
  });

  it('acknowledges payloads with no customer messages', async () => {
    const handler = createMessengerHandler({
      env: { ...ENABLED_ENV, META_APP_SECRET: 'app-secret' },
      store: stubStore(null),
      adapter: new DryRunReplyAdapter(),
    });
    const res = mockRes();
    const emptyPayload = { object: 'page', entry: [] };
    const raw = JSON.stringify(emptyPayload);
    const sig =
      'sha256=' + createHmac('sha256', 'app-secret').update(raw).digest('hex');
    await handler(
      { method: 'POST', headers: { 'x-hub-signature-256': sig }, body: emptyPayload, rawBody: raw },
      res,
    );
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.payload, { received: true, processed: 0, outcomes: [] });
  });

  it('GT-303: fails closed with 503 when enabled but META_APP_SECRET is not configured', async () => {
    const adapter = new DryRunReplyAdapter();
    const handler = createMessengerHandler({
      env: ENABLED_ENV,
      store: stubStore({
        businessId: 'biz-handler-1',
        pageId: 'page-1',
        status: 'connected',
        externalLabel: null,
      }),
      adapter,
    });
    const res = mockRes();
    await handler({ method: 'POST', headers: {}, body: PAGE_PAYLOAD }, res);
    assert.equal(res.statusCode, 503);
    assert.deepEqual(res.payload, { error: 'app_secret_not_configured' });
    assert.equal(adapter.sent.length, 0);
  });

  it('rejects other methods with 405 once enabled', async () => {
    const handler = createMessengerHandler({ env: ENABLED_ENV });
    const res = mockRes();
    await handler({ method: 'PUT', headers: {}, body: {} }, res);
    assert.equal(res.statusCode, 405);
  });
});

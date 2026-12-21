import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MAX_BODY_CHARS,
  MAX_MESSAGES,
  MAX_RAW_MESSAGE_CHARS,
  validateMessagesPayload,
  validatePartySize,
} from './_validateCore';
import {
  RATE_LIMIT_TIMEOUT_MS,
  SHEET_TIMEOUT_MS,
  STATIC_PRICE_BLOCK,
  UPSTREAM_FALLBACK_REPLY,
  UPSTREAM_TIMEOUT_MS,
  buildSystemInstruction,
  checkDurableThrottle,
  createChatHandler,
  extractClientIp,
  fetchWithTimeout,
  formatSheetPriceBlock,
  loadBusinessPriceBlock,
  loadLivePriceBlock,
  looksTaglish,
  normalizeReply,
  maxDuration,
  pruneThrottleForTest,
  replyLanguageLine,
  sanitizeMessages,
  throttleEntryCountForTest,
  type SheetFetch,
} from './chat';

/*
  GT-245: the in-site bot's price block. The static block is the fallback
  of record (the locked Chatsuki prices); the live block is built only
  from rows of the business's own price_sheet_items, and every failure
  mode resolves to null so the caller falls back instead of inventing.
*/

describe('static price block (fallback of record)', () => {
  it('carries the three locked prices', () => {
    assert.ok(STATIC_PRICE_BLOCK.includes('5,500'));
    assert.ok(STATIC_PRICE_BLOCK.includes('2,750'));
    assert.ok(STATIC_PRICE_BLOCK.includes('12,000'));
  });

  it('is embedded verbatim by buildSystemInstruction', () => {
    const instruction = buildSystemInstruction(STATIC_PRICE_BLOCK);
    assert.ok(instruction.includes(STATIC_PRICE_BLOCK));
    assert.ok(instruction.includes('epimetheus.support@gmail.com'));
    assert.ok(!instruction.includes('\u2014'));
  });
});

describe('formatSheetPriceBlock', () => {
  it('formats rows with units', () => {
    const block = formatSheetPriceBlock([
      { name: 'Barista Tasting Set', price: 1500, unit: 'for 2 pax' },
      { name: 'Lounge Table', price: '2500', unit: null },
    ]);
    assert.ok(block);
    assert.ok(block.includes('- Barista Tasting Set: ₱1,500 for 2 pax'));
    assert.ok(block.includes('- Lounge Table: ₱2,500'));
    assert.ok(block.includes('Never invent another price'));
  });

  it('returns null for an empty or all-invalid sheet', () => {
    assert.equal(formatSheetPriceBlock([]), null);
    assert.equal(
      formatSheetPriceBlock([{ name: '', price: 100, unit: null }]),
      null,
    );
    assert.equal(
      formatSheetPriceBlock([{ name: 'X', price: -5, unit: null }]),
      null,
    );
  });
});

function fakeFetch(routes: Record<string, { ok: boolean; body: unknown }>): SheetFetch {
  return async (url) => {
    for (const [prefix, route] of Object.entries(routes)) {
      if (url.includes(prefix)) {
        return { ok: route.ok, json: async () => route.body };
      }
    }
    return { ok: false, json: async () => null };
  };
}

const ENV = {
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_SERVICE_ROLE_KEY: 'test-key',
};

describe('GT-257 Phase 1: pricing clarity and grounding in the Gemini instruction', () => {
  it('static block states the remaining 2,750 due at the live walkthrough', () => {
    assert.ok(STATIC_PRICE_BLOCK.includes('5,500 pesos one time in total'));
    assert.ok(STATIC_PRICE_BLOCK.includes('remaining 2,750 pesos is due at the live walkthrough'));
    assert.ok(STATIC_PRICE_BLOCK.includes('regular setup 12,000 pesos'));
  });

  it('GT-310: static block states the deposit first, as half of the total pilot price', () => {
    assert.ok(
      STATIC_PRICE_BLOCK.includes(
        'the deposit to start the pilot is 2,750 pesos, which is half of the 5,500 pesos total pilot price',
      ),
    );
    assert.ok(
      STATIC_PRICE_BLOCK.indexOf('the deposit to start the pilot is 2,750 pesos') <
        STATIC_PRICE_BLOCK.indexOf('5,500 pesos one time in total'),
      'the deposit figure must be stated before the total is named as a one-time price',
    );
  });

  it('GT-310: instruction pins the deposit rule, 5,500 is only ever the total', () => {
    const instruction = buildSystemInstruction(STATIC_PRICE_BLOCK);
    assert.ok(instruction.includes('Deposit rule: when asked about the deposit, state ₱2,750 as the deposit'));
    assert.ok(instruction.includes('₱5,500 may only ever be named as the total pilot price, never as the deposit'));
    assert.ok(instruction.includes('Never present a figure and then correct it'));
  });

  it('GT-313: static block states there is no monthly fee or subscription', () => {
    assert.ok(STATIC_PRICE_BLOCK.includes('no monthly fee and no subscription'));
    assert.ok(STATIC_PRICE_BLOCK.includes('one-time payments only'));
  });

  it('GT-313: instruction answers the monthly fee question directly, never as unpublished', () => {
    const instruction = buildSystemInstruction(STATIC_PRICE_BLOCK);
    assert.ok(instruction.includes('Monthly fee: there is none'));
    assert.ok(instruction.includes('Never say the monthly fee is not published'));
  });

  it('GT-313: instruction leads refund answers with the no-policy-published line', () => {
    const instruction = buildSystemInstruction(STATIC_PRICE_BLOCK);
    assert.ok(
      instruction.includes('state plainly that Chatsuki has not published a refund or cancellation policy'),
    );
  });

  it('instruction routes cancellation and post-pilot pricing to the email, unpublished', () => {
    const instruction = buildSystemInstruction(STATIC_PRICE_BLOCK);
    assert.ok(instruction.includes('no post-pilot pricing are published'));
    assert.ok(instruction.includes('epimetheus.support@gmail.com'));
    assert.ok(instruction.includes('never describe disconnecting as cancelling'));
    assert.ok(instruction.includes('remaining 2,750 pesos is due only at that walkthrough'));
  });

  it('instruction carries no 3-day setup claim and no em dash', () => {
    const instruction = buildSystemInstruction(STATIC_PRICE_BLOCK);
    assert.equal(instruction.includes('3 days'), false);
    assert.equal(instruction.includes('3-day'), false);
    assert.equal(instruction.includes('\u2014'), false);
  });

  it('GT-352 (A-351-04): instruction carries the regular and pilot inclusions, so the live Gemini path answers the regular-plan chip from the same facts as siteBot', () => {
    const instruction = buildSystemInstruction(STATIC_PRICE_BLOCK);
    assert.ok(instruction.includes('What each setup includes'));
    assert.ok(instruction.includes('the pilot setup and the regular setup are the same setup'));
    assert.ok(instruction.includes('free web desk included for browser chats and bookings'));
    assert.ok(instruction.includes('The pilot is 5,500 pesos one time in total'));
    assert.ok(instruction.includes('the regular setup is 12,000 pesos one time, paid once in full'));
    assert.ok(instruction.includes('Never invent another inclusion for either setup'));
  });

  it('GT-308: instruction states notifications are not part of the setup', () => {
    const instruction = buildSystemInstruction(STATIC_PRICE_BLOCK);
    assert.ok(instruction.includes('not part of the current setup'));
    assert.ok(instruction.includes('bookings register and the sales pipeline'));
    assert.equal(instruction.includes('Telegram alert and a reminder'), false);
    assert.equal(instruction.includes('sends each confirmed booking'), false);
    assert.equal(instruction.includes('owner calendar, booking sheet'), false);
  });
});

describe('GT-257 Phase 1: upstream deadlines', () => {
  it('maxDuration covers the worst case server path and stays far under the old 300s', () => {
    assert.ok(maxDuration * 1000 >= SHEET_TIMEOUT_MS + UPSTREAM_TIMEOUT_MS);
    assert.ok(maxDuration <= 60);
    assert.ok(UPSTREAM_TIMEOUT_MS < 12000, 'server deadline must beat the 12s client budget');
  });

  it('fetchWithTimeout aborts a hung fetch at the deadline', async () => {
    let aborted = false;
    const hanging = (_url: string, init?: { signal?: AbortSignal }) =>
      new Promise<never>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          aborted = true;
          reject(new Error('aborted'));
        });
      });
    const started = Date.now();
    await assert.rejects(fetchWithTimeout('https://example.invalid', {}, 60, hanging));
    const elapsed = Date.now() - started;
    assert.equal(aborted, true, 'the underlying request must be aborted, not just abandoned');
    assert.ok(elapsed < 3000, `expected a fast cut, took ${elapsed}ms`);
  });

  it('the handler cuts a hung Gemini call at the upstream deadline and answers a friendly fallback', async () => {
    let aborted = false;
    const hanging = (_url: string, init?: { signal?: AbortSignal }) =>
      new Promise<never>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          aborted = true;
          reject(new Error('aborted'));
        });
      });
    const handler = createChatHandler({
      fetchFn: hanging,
      env: { GEMINI_API_KEY: 'test-key' },
    });
    let statusCode = 0;
    let payload: unknown = null;
    const res = {
      status(code: number) {
        statusCode = code;
        return res;
      },
      json(body: unknown) {
        payload = body;
      },
    };
    const started = Date.now();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '203.0.113.57' },
        body: { messages: [{ role: 'user', text: 'How do I cancel?' }], lang: 'en' },
      },
      res,
    );
    const elapsed = Date.now() - started;
    assert.equal(aborted, true);
    assert.equal(statusCode, 200);
    assert.deepEqual(payload, {
      reply:
        'Sorry, I could not get an answer just now. Please try again in a moment, or email epimetheus.support@gmail.com and a person will help you.',
    });
    /*
      GT-323: the handler retries a failed upstream call exactly once,
      so a hung upstream is now cut at the deadline twice before the
      fallback is answered. The bound below is two deadlines, not one.
    */
    assert.ok(
      elapsed >= 2 * UPSTREAM_TIMEOUT_MS - 500 && elapsed < 2 * UPSTREAM_TIMEOUT_MS + 5000,
      `expected two cuts near ${2 * UPSTREAM_TIMEOUT_MS}ms, took ${elapsed}ms`,
    );
  });
});

describe('GT-257 Phase 1: the same hard questions on the Gemini path (mocked upstream)', () => {
  const QUESTIONS = [
    'How do I cancel?',
    'How much per month after the pilot?',
    'Do you offer a discount or a refund?',
    'Magkano ang buwanan?',
    'Gusto kong ikansela ang serbisyo',
  ];

  for (const question of QUESTIONS) {
    it(`sends the grounding rules with the question: ${question}`, async () => {
      let sentInstruction = '';
      let sentContents = '';
      const mockFetch = async (url: string, init?: { body?: string }) => {
        assert.ok(url.includes('generativelanguage.googleapis.com'));
        const parsed = JSON.parse(init?.body ?? '{}') as {
          system_instruction?: { parts?: Array<{ text?: string }> };
          contents?: Array<{ parts?: Array<{ text?: string }> }>;
        };
        sentInstruction = parsed.system_instruction?.parts?.[0]?.text ?? '';
        sentContents = JSON.stringify(parsed.contents ?? []);
        return {
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: 'Mocked grounded reply' }] } }],
          }),
        };
      };
      const handler = createChatHandler({
        fetchFn: mockFetch,
        env: { GEMINI_API_KEY: 'test-key' },
      });
      let statusCode = 0;
      let payload: unknown = null;
      const res = {
        status(code: number) {
          statusCode = code;
          return res;
        },
        json(body: unknown) {
          payload = body;
        },
      };
      await handler(
        {
          method: 'POST',
          headers: { 'x-forwarded-for': '203.0.113.99' },
          body: { messages: [{ role: 'user', text: question }], lang: 'en' },
        },
        res,
      );
      assert.equal(statusCode, 200);
      assert.deepEqual(payload, { reply: 'Mocked grounded reply' });
      assert.ok(sentContents.includes(question));
      // The model is instructed, in the same request, to never invent
      // the figures these questions fish for.
      assert.ok(sentInstruction.includes('no post-pilot pricing are published'));
      assert.ok(sentInstruction.includes('Never invent another price, discount, retainer, or fee'));
      assert.ok(sentInstruction.includes('remaining 2,750 pesos is due at the live walkthrough'));
      assert.equal(sentInstruction.includes('3 days'), false);
    });
  }
});

describe('loadLivePriceBlock', () => {
  it('returns null without a service key or URL', async () => {
    const fetchFn = fakeFetch({});
    assert.equal(await loadLivePriceBlock({}, fetchFn), null);
    assert.equal(
      await loadLivePriceBlock({ SUPABASE_URL: ENV.SUPABASE_URL }, fetchFn),
      null,
    );
  });

  it('GT-294: without CHATSUKI_BOT_BUSINESS_ID it never grounds on a table business', async () => {
    // Regression for the live 2026-12-02 incident: the earliest-business
    // fallback grounded the public website bot on a sample pickleball
    // sheet ("Ball: ₱50") instead of the published Chatsuki prices.
    // With no house business configured the loader must return null so
    // the caller falls back to STATIC_PRICE_BLOCK, and it must not
    // touch the businesses or price_sheet_items tables at all.
    let calls = 0;
    const countingFetch: SheetFetch = async () => {
      calls += 1;
      return { ok: true, json: async () => [{ id: 'biz-1' }] };
    };
    assert.equal(await loadLivePriceBlock(ENV, countingFetch), null);
    assert.equal(calls, 0);
    const sheetFetch = fakeFetch({
      '/businesses?': { ok: true, body: [{ id: 'biz-1' }] },
      '/price_sheet_items?': {
        ok: true,
        body: [{ name: 'Ball', price: 50, unit: null }],
      },
    });
    assert.equal(await loadLivePriceBlock(ENV, sheetFetch), null);
  });

  it('honors CHATSUKI_BOT_BUSINESS_ID without the businesses lookup', async () => {
    const fetchFn = fakeFetch({
      '/price_sheet_items?': {
        ok: true,
        body: [{ name: 'Massage', price: 800, unit: null }],
      },
    });
    const block = await loadLivePriceBlock(
      { ...ENV, CHATSUKI_BOT_BUSINESS_ID: 'biz-9' },
      fetchFn,
    );
    assert.ok(block);
    assert.ok(block.includes('- Massage: ₱800'));
  });

  it('returns null when the configured house sheet is empty', async () => {
    const emptySheet = fakeFetch({
      '/price_sheet_items?': { ok: true, body: [] },
    });
    assert.equal(
      await loadLivePriceBlock(
        { ...ENV, CHATSUKI_BOT_BUSINESS_ID: 'biz-9' },
        emptySheet,
      ),
      null,
    );
  });

  it('returns null on HTTP failure or a thrown fetch', async () => {
    const failing = fakeFetch({
      '/price_sheet_items?': { ok: false, body: null },
    });
    assert.equal(
      await loadLivePriceBlock(
        { ...ENV, CHATSUKI_BOT_BUSINESS_ID: 'biz-9' },
        failing,
      ),
      null,
    );
    const throwing: SheetFetch = async () => {
      throw new Error('network down');
    };
    assert.equal(
      await loadLivePriceBlock(
        { ...ENV, CHATSUKI_BOT_BUSINESS_ID: 'biz-9' },
        throwing,
      ),
      null,
    );
  });
});

describe('GT-294: website handler grounding regression (live incident 2026-12-02)', () => {
  it('sends the static Chatsuki prices upstream, never a table business sheet', async () => {
    let sentInstruction = '';
    const routingFetch = async (url: string, init?: { body?: string }) => {
      if (url.includes('generativelanguage.googleapis.com')) {
        const parsed = JSON.parse(init?.body ?? '{}') as {
          system_instruction?: { parts?: Array<{ text?: string }> };
        };
        sentInstruction = parsed.system_instruction?.parts?.[0]?.text ?? '';
        return {
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: 'Mocked grounded reply' }] } }],
          }),
        };
      }
      if (url.includes('/businesses?')) {
        return { ok: true, json: async () => [{ id: 'biz-1' }] };
      }
      if (url.includes('/price_sheet_items?')) {
        return {
          ok: true,
          json: async () => [{ name: 'Ball', price: 50, unit: null }],
        };
      }
      return { ok: false, json: async () => null };
    };
    const handler = createChatHandler({
      fetchFn: routingFetch,
      env: { ...ENV, GEMINI_API_KEY: 'test-key' },
    });
    let statusCode = 0;
    const res = {
      status(code: number) {
        statusCode = code;
        return res;
      },
      json() {},
    };
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '203.0.113.77' },
        body: {
          messages: [{ role: 'user', text: 'What are your prices?' }],
          lang: 'en',
        },
      },
      res,
    );
    assert.equal(statusCode, 200);
    assert.ok(sentInstruction.includes('pilot setup is 5,500 pesos one time in total'));
    assert.ok(sentInstruction.includes('regular setup 12,000 pesos'));
    assert.equal(sentInstruction.includes('Ball'), false);
  });
});

describe('GT-264: Tagalog mode is Taglish (owner order, Nov 30, 2026)', () => {
  it('the language line specifies Taglish for tl and plain English for en', () => {
    const tl = replyLanguageLine('tl');
    assert.ok(tl.includes('Taglish'));
    assert.ok(tl.includes('natural mix of Tagalog and English'));
    assert.ok(tl.includes('never formal pure Tagalog'));
    assert.equal(replyLanguageLine('en'), 'Reply in English.');
  });

  function capturingFetch(captured: { instruction: string }) {
    return async (url: string, init?: { body?: string }) => {
      assert.ok(url.includes('generativelanguage.googleapis.com'));
      const parsed = JSON.parse(init?.body ?? '{}') as {
        system_instruction?: { parts?: Array<{ text?: string }> };
      };
      captured.instruction = parsed.system_instruction?.parts?.[0]?.text ?? '';
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: 'Mocked reply' }] } }],
        }),
      };
    };
  }

  function makeResBox() {
    const box = { code: 0, payload: null as unknown };
    const res = {
      status(code: number) {
        box.code = code;
        return res;
      },
      json(body: unknown) {
        box.payload = body;
      },
    };
    return { box, res };
  }

  it('a tl mode request instructs the model to reply in Taglish', async () => {
    const captured = { instruction: '' };
    const handler = createChatHandler({
      fetchFn: capturingFetch(captured),
      env: { GEMINI_API_KEY: 'test-key' },
    });
    const { box, res } = makeResBox();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '203.0.113.211' },
        body: { messages: [{ role: 'user', text: 'Magkano po?' }], lang: 'tl' },
      },
      res,
    );
    assert.equal(box.code, 200);
    assert.ok(captured.instruction.includes('Reply in Taglish'));
    assert.ok(!captured.instruction.includes('Reply in Tagalog.'));
  });

  it('an en mode request still instructs plain English, never Taglish', async () => {
    const captured = { instruction: '' };
    const handler = createChatHandler({
      fetchFn: capturingFetch(captured),
      env: { GEMINI_API_KEY: 'test-key' },
    });
    const { box, res } = makeResBox();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '203.0.113.212' },
        body: { messages: [{ role: 'user', text: 'How much?' }], lang: 'en' },
      },
      res,
    );
    assert.equal(box.code, 200);
    assert.ok(captured.instruction.includes('Reply in English.'));
    assert.ok(!captured.instruction.includes('Taglish'));
  });

  it('the tl mode busy fallback reply is Taglish', async () => {
    const captured = { instruction: '' };
    const handler = createChatHandler({
      fetchFn: capturingFetch(captured),
      env: { GEMINI_API_KEY: 'test-key' },
    });
    let last = { code: 0, payload: null as unknown };
    for (let i = 0; i < 11; i += 1) {
      const { box, res } = makeResBox();
      await handler(
        {
          method: 'POST',
          headers: { 'x-forwarded-for': '203.0.113.213' },
          body: { messages: [{ role: 'user', text: `Ping ${i}` }], lang: 'tl' },
        },
        res,
      );
      last = box;
    }
    assert.equal(last.code, 429);
    const reply = (last.payload as { reply?: string }).reply ?? '';
    // Taglish markers: English words mixed into a Tagalog sentence.
    assert.ok(reply.includes('Busy lang'));
    assert.ok(reply.includes('Wait lang'));
    assert.ok(reply.includes('magtanong'));
  });
});

describe('GT-290 B1: chat guard parity (caps, history, method, throttle shape)', () => {
  function capturingHandler(captured: { contents: Array<{ role: string; parts: Array<{ text: string }> }> }) {
    const mockFetch = async (url: string, init?: { body?: string }) => {
      assert.ok(url.includes('generativelanguage.googleapis.com'));
      const parsed = JSON.parse(init?.body ?? '{}') as {
        contents?: Array<{ role: string; parts: Array<{ text: string }> }>;
      };
      captured.contents = parsed.contents ?? [];
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: 'Mocked reply' }] } }],
        }),
      };
    };
    return createChatHandler({
      fetchFn: mockFetch,
      env: { GEMINI_API_KEY: 'test-key' },
    });
  }

  function makeResBox() {
    const box = { code: 0, payload: null as unknown };
    const res = {
      status(code: number) {
        box.code = code;
        return res;
      },
      json(body: unknown) {
        box.payload = body;
      },
    };
    return { box, res };
  }

  it('caps each message at 500 characters on the handler path', async () => {
    const captured = { contents: [] as Array<{ role: string; parts: Array<{ text: string }> }> };
    const handler = capturingHandler(captured);
    const { box, res } = makeResBox();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '203.0.113.301' },
        body: { messages: [{ role: 'user', text: 'x'.repeat(600) }], lang: 'en' },
      },
      res,
    );
    assert.equal(box.code, 200);
    assert.equal(captured.contents.length, 1);
    assert.equal(captured.contents[0].parts[0].text.length, 500);
  });

  it('sanitizeMessages caps at 500 chars and keeps only the last 12 messages', () => {
    assert.equal(
      sanitizeMessages([{ role: 'user', text: 'y'.repeat(700) }])[0].text.length,
      500,
    );
    const many = Array.from({ length: 20 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'model',
      text: `m${i}`,
    }));
    const kept = sanitizeMessages(many);
    assert.equal(kept.length, 12);
    assert.equal(kept[0].text, 'm8');
    assert.equal(kept[kept.length - 1].text, 'm19');
  });

  it('keeps only the last 12 messages of history on the handler path', async () => {
    const captured = { contents: [] as Array<{ role: string; parts: Array<{ text: string }> }> };
    const handler = capturingHandler(captured);
    const { box, res } = makeResBox();
    const messages = Array.from({ length: 20 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'model',
      text: `m${i}`,
    }));
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '203.0.113.302' },
        body: { messages, lang: 'en' },
      },
      res,
    );
    assert.equal(box.code, 200);
    assert.equal(captured.contents.length, 12);
    assert.equal(captured.contents[0].parts[0].text, 'm8');
  });

  it('rejects non-POST methods with 405 and an empty message list with 400', async () => {
    const captured = { contents: [] as Array<{ role: string; parts: Array<{ text: string }> }> };
    const handler = capturingHandler(captured);
    const put = makeResBox();
    await handler(
      {
        method: 'PUT',
        headers: { 'x-forwarded-for': '203.0.113.303' },
        body: { messages: [{ role: 'user', text: 'Hi' }], lang: 'en' },
      },
      put.res,
    );
    assert.equal(put.box.code, 405);
    assert.deepEqual(put.box.payload, { error: 'method_not_allowed' });

    const empty = makeResBox();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '203.0.113.304' },
        body: { messages: [], lang: 'en' },
      },
      empty.res,
    );
    assert.equal(empty.box.code, 400);
    assert.deepEqual(empty.box.payload, { error: 'no_messages' });
  });

  it('the eleventh request in a minute returns a clean 429 JSON reply in English', async () => {
    const captured = { contents: [] as Array<{ role: string; parts: Array<{ text: string }> }> };
    const handler = capturingHandler(captured);
    let last = { code: 0, payload: null as unknown };
    for (let i = 0; i < 11; i += 1) {
      const { box, res } = makeResBox();
      await handler(
        {
          method: 'POST',
          headers: { 'x-forwarded-for': '203.0.113.305' },
          body: { messages: [{ role: 'user', text: `Ping ${i}` }], lang: 'en' },
        },
        res,
      );
      if (i < 10) assert.equal(box.code, 200);
      last = box;
    }
    assert.equal(last.code, 429);
    const payload = last.payload as { reply?: string; error?: string };
    assert.ok(payload.reply);
    assert.ok(payload.reply.includes('epimetheus.support@gmail.com'));
    assert.equal(payload.error, undefined);
  });
});

describe('GT-290 B1: throttle map pruning', () => {
  it('pruning deletes entries whose timestamps have all expired and keeps throttle semantics', async () => {
    const mockFetch = async () => ({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Mocked reply' }] } }],
      }),
    });
    const handler = createChatHandler({
      fetchFn: mockFetch,
      env: { GEMINI_API_KEY: 'test-key' },
    });
    function makeResBox() {
      const box = { code: 0, payload: null as unknown };
      const res = {
        status(code: number) {
          box.code = code;
          return res;
        },
        json(body: unknown) {
          box.payload = body;
        },
      };
      return { box, res };
    }
    for (const ip of ['198.51.100.201', '198.51.100.202']) {
      const { box, res } = makeResBox();
      await handler(
        {
          method: 'POST',
          headers: { 'x-forwarded-for': ip },
          body: { messages: [{ role: 'user', text: 'Hi' }], lang: 'en' },
        },
        res,
      );
      assert.equal(box.code, 200);
    }
    assert.ok(throttleEntryCountForTest() >= 2);
    // Every entry in the map was created seconds ago at most, so a
    // prune two windows in the future must reclaim all of them.
    pruneThrottleForTest(Date.now() + 120_000);
    assert.equal(throttleEntryCountForTest(), 0);
    // Semantics after pruning: a pruned IP is a fresh IP, not throttled.
    const { box, res } = makeResBox();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '198.51.100.201' },
        body: { messages: [{ role: 'user', text: 'Hi again' }], lang: 'en' },
      },
      res,
    );
    assert.equal(box.code, 200);
  });
});

describe('GT-291: durable rate limiter (011_rate_limits.sql), fail open', () => {
  const RL_ENV = {
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
  };

  function rpcFetch(result: { ok: boolean; body?: unknown }, captured?: { url?: string; body?: unknown }) {
    return async (url: string, init?: { body?: string }) => {
      if (captured) {
        captured.url = url;
        captured.body = JSON.parse(init?.body ?? '{}');
      }
      return { ok: result.ok, json: async () => result.body ?? null };
    };
  }

  it('returns the RPC boolean and sends the shared-limit arguments', async () => {
    const captured: { url?: string; body?: unknown } = {};
    const over = await checkDurableThrottle(
      RL_ENV, rpcFetch({ ok: true, body: true }, captured) as never, 'chat', '203.0.113.400');
    assert.equal(over, true);
    assert.ok(captured.url?.includes('/rest/v1/rpc/rate_limit_hit'));
    assert.deepEqual(captured.body, {
      p_bucket: 'chat',
      p_key: '203.0.113.400',
      p_window_seconds: 60,
      p_max: 10,
    });
    const under = await checkDurableThrottle(
      RL_ENV, rpcFetch({ ok: true, body: false }) as never, 'chat', '203.0.113.400');
    assert.equal(under, false);
  });

  it('returns null (fail open) on HTTP error, throw, and non-boolean replies', async () => {
    assert.equal(
      await checkDurableThrottle(RL_ENV, rpcFetch({ ok: false }) as never, 'chat', 'ip'),
      null);
    assert.equal(
      await checkDurableThrottle(RL_ENV, rpcFetch({ ok: true, body: 'yes' }) as never, 'chat', 'ip'),
      null);
    const throwing = async () => { throw new Error('network down'); };
    assert.equal(
      await checkDurableThrottle(RL_ENV, throwing as never, 'chat', 'ip'),
      null);
  });

  it('returns null without any fetch when Supabase is not configured', async () => {
    let calls = 0;
    const counting = async () => {
      calls += 1;
      return { ok: true, json: async () => true };
    };
    assert.equal(
      await checkDurableThrottle({}, counting as never, 'chat', 'ip'),
      null);
    assert.equal(calls, 0);
  });

  it('aborts a hung RPC at the deadline and still fails open', async () => {
    const hanging = (_url: string, init?: { signal?: AbortSignal }) =>
      new Promise<never>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    const started = Date.now();
    const result = await checkDurableThrottle(
      RL_ENV, hanging as never, 'chat', 'ip');
    assert.equal(result, null);
    assert.ok(Date.now() - started < RATE_LIMIT_TIMEOUT_MS + 1000);
  });

  function makeResBox() {
    const box = { code: 0, payload: null as unknown };
    const res = {
      status(code: number) {
        box.code = code;
        return res;
      },
      json(body: unknown) {
        box.payload = body;
      },
    };
    return { box, res };
  }

  it('handler answers 429 on the first request when the shared limit says over, and never calls Gemini', async () => {
    let geminiCalls = 0;
    const fetchFn = async (url: string) => {
      if (url.includes('/rpc/rate_limit_hit')) {
        return { ok: true, json: async () => true };
      }
      if (url.includes('generativelanguage.googleapis.com')) {
        geminiCalls += 1;
        return {
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: 'Mocked reply' }] } }],
          }),
        };
      }
      return { ok: false, json: async () => null };
    };
    const handler = createChatHandler({
      fetchFn: fetchFn as never,
      env: { GEMINI_API_KEY: 'test-key', ...RL_ENV },
    });
    const { box, res } = makeResBox();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '203.0.113.401' },
        body: { messages: [{ role: 'user', text: 'Hi' }], lang: 'en' },
      },
      res,
    );
    assert.equal(box.code, 429);
    assert.ok((box.payload as { reply?: string }).reply?.includes('epimetheus.support@gmail.com'));
    assert.equal(geminiCalls, 0);
  });

  it('handler fails open when the RPC errors (011 not applied): the request is served normally', async () => {
    const fetchFn = async (url: string) => {
      if (url.includes('/rpc/rate_limit_hit')) {
        return { ok: false, status: 404, json: async () => ({ message: 'not found' }) };
      }
      if (url.includes('generativelanguage.googleapis.com')) {
        return {
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: 'Mocked reply' }] } }],
          }),
        };
      }
      return { ok: false, json: async () => null };
    };
    const handler = createChatHandler({
      fetchFn: fetchFn as never,
      env: { GEMINI_API_KEY: 'test-key', ...RL_ENV },
    });
    const { box, res } = makeResBox();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '203.0.113.402' },
        body: { messages: [{ role: 'user', text: 'Hi' }], lang: 'en' },
      },
      res,
    );
    assert.equal(box.code, 200);
    assert.equal((box.payload as { reply?: string }).reply, 'Mocked reply');
  });
});

describe('GT-292 Phase A: strict payload validation on /api/chat', () => {
  function makeResBox() {
    const box = { code: 0, payload: null as unknown };
    const res = {
      status(code: number) {
        box.code = code;
        return res;
      },
      json(body: unknown) {
        box.payload = body;
      },
    };
    return { box, res };
  }

  function countingHandler(counter: { gemini: number }) {
    const mockFetch = async (url: string) => {
      if (url.includes('generativelanguage.googleapis.com')) counter.gemini += 1;
      return {
        ok: true,
        json: async () => ({
          candidates: [{ content: { parts: [{ text: 'Mocked reply' }] } }],
        }),
      };
    };
    return createChatHandler({
      fetchFn: mockFetch as never,
      env: { GEMINI_API_KEY: 'test-key' },
    });
  }

  async function post(
    handler: ReturnType<typeof countingHandler>,
    ip: string,
    body: unknown,
  ) {
    const { box, res } = makeResBox();
    await handler(
      { method: 'POST', headers: { 'x-forwarded-for': ip }, body },
      res,
    );
    return box;
  }

  it('rejects an invalid lang value with 400 and never calls Gemini', async () => {
    const counter = { gemini: 0 };
    const handler = countingHandler(counter);
    const fr = await post(handler, '203.0.113.501', {
      messages: [{ role: 'user', text: 'Hi' }],
      lang: 'fr',
    });
    assert.equal(fr.code, 400);
    assert.deepEqual(fr.payload, { error: 'invalid_request', field: 'lang' });
    const numeric = await post(handler, '203.0.113.502', {
      messages: [{ role: 'user', text: 'Hi' }],
      lang: 7,
    });
    assert.equal(numeric.code, 400);
    assert.deepEqual(numeric.payload, { error: 'invalid_request', field: 'lang' });
    assert.equal(counter.gemini, 0);
  });

  it('a missing lang still defaults to English and is served', async () => {
    const counter = { gemini: 0 };
    const box = await post(countingHandler(counter), '203.0.113.503', {
      messages: [{ role: 'user', text: 'Hi' }],
    });
    assert.equal(box.code, 200);
    assert.equal(counter.gemini, 1);
  });

  it('rejects a non-array messages value and a non-object body', async () => {
    const counter = { gemini: 0 };
    const handler = countingHandler(counter);
    const notArray = await post(handler, '203.0.113.504', {
      messages: 'hello',
      lang: 'en',
    });
    assert.equal(notArray.code, 400);
    assert.deepEqual(notArray.payload, { error: 'invalid_request', field: 'messages' });
    const arrayBody = await post(handler, '203.0.113.505', [
      { role: 'user', text: 'Hi' },
    ]);
    assert.equal(arrayBody.code, 400);
    assert.deepEqual(arrayBody.payload, { error: 'invalid_request', field: 'body' });
    const malformed = await post(handler, '203.0.113.506', '{not json');
    assert.equal(malformed.code, 400);
    assert.deepEqual(malformed.payload, { error: 'invalid_request', field: 'body' });
    assert.equal(counter.gemini, 0);
  });

  it('rejects unknown roles and non-string text, naming the field', async () => {
    const counter = { gemini: 0 };
    const handler = countingHandler(counter);
    const badRole = await post(handler, '203.0.113.507', {
      messages: [{ role: 'system', text: 'Hi' }],
      lang: 'en',
    });
    assert.equal(badRole.code, 400);
    assert.deepEqual(badRole.payload, { error: 'invalid_request', field: 'role' });
    const badText = await post(handler, '203.0.113.508', {
      messages: [{ role: 'user', text: 42 }],
      lang: 'en',
    });
    assert.equal(badText.code, 400);
    assert.deepEqual(badText.payload, { error: 'invalid_request', field: 'text' });
    const notObject = await post(handler, '203.0.113.509', {
      messages: ['just a string'],
      lang: 'en',
    });
    assert.equal(notObject.code, 400);
    assert.deepEqual(notObject.payload, { error: 'invalid_request', field: 'messages' });
    assert.equal(counter.gemini, 0);
  });

  it('rejects a single message beyond the raw per-field cap instead of truncating it', async () => {
    const counter = { gemini: 0 };
    const box = await post(countingHandler(counter), '203.0.113.510', {
      messages: [{ role: 'user', text: 'x'.repeat(MAX_RAW_MESSAGE_CHARS + 1) }],
      lang: 'en',
    });
    assert.equal(box.code, 400);
    assert.deepEqual(box.payload, { error: 'invalid_request', field: 'text' });
    assert.equal(counter.gemini, 0);
  });

  it('rejects more than the raw message count cap', async () => {
    const counter = { gemini: 0 };
    const messages = Array.from({ length: MAX_MESSAGES + 1 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'model',
      text: 'hi',
    }));
    const box = await post(countingHandler(counter), '203.0.113.511', {
      messages,
      lang: 'en',
    });
    assert.equal(box.code, 400);
    assert.deepEqual(box.payload, { error: 'invalid_request', field: 'messages' });
    assert.equal(counter.gemini, 0);
  });

  it('rejects a whole body beyond the serialized size cap', async () => {
    const counter = { gemini: 0 };
    const messages = Array.from({ length: 50 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'model',
      text: 'x'.repeat(500),
    }));
    assert.ok(JSON.stringify({ messages }).length > MAX_BODY_CHARS);
    const box = await post(countingHandler(counter), '203.0.113.512', {
      messages,
      lang: 'en',
    });
    assert.equal(box.code, 400);
    assert.deepEqual(box.payload, { error: 'payload_too_large' });
    assert.equal(counter.gemini, 0);
  });

  it('validateMessagesPayload pins the shared rules directly', () => {
    assert.deepEqual(validateMessagesPayload(undefined), {
      ok: false,
      error: 'no_messages',
    });
    assert.deepEqual(validateMessagesPayload([]), {
      ok: false,
      error: 'no_messages',
    });
    assert.deepEqual(validateMessagesPayload([{ role: 'user', text: 'hi' }]), {
      ok: true,
    });
    assert.equal(validateMessagesPayload([{ role: 'admin', text: 'hi' }]).ok, false);
  });

  it('validatePartySize accepts only integers from 1 to 200 when present', () => {
    assert.deepEqual(validatePartySize(undefined), { ok: true });
    assert.deepEqual(validatePartySize(null), { ok: true });
    assert.deepEqual(validatePartySize(1), { ok: true, value: 1 });
    assert.deepEqual(validatePartySize(200), { ok: true, value: 200 });
    for (const bad of [0, 201, -3, 2.5, '4', true, Number.NaN]) {
      assert.equal(validatePartySize(bad).ok, false, `partySize ${String(bad)}`);
    }
  });
});

describe('GT-292 Phase A: every outbound call is timeout bounded', () => {
  it('all timeout constants are at most 10 seconds', () => {
    assert.ok(SHEET_TIMEOUT_MS <= 10_000);
    assert.ok(UPSTREAM_TIMEOUT_MS <= 10_000);
    assert.ok(RATE_LIMIT_TIMEOUT_MS <= 10_000);
  });

  it('loadBusinessPriceBlock bounds its own fetch: a hung sheet fetch resolves null at the deadline', async () => {
    const hanging = (_url: string, init?: { signal?: AbortSignal }) =>
      new Promise<never>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      });
    const started = Date.now();
    const block = await loadBusinessPriceBlock(
      ENV,
      hanging as unknown as SheetFetch,
      'biz-1',
    );
    const elapsed = Date.now() - started;
    assert.equal(block, null);
    assert.ok(
      elapsed >= SHEET_TIMEOUT_MS - 500 && elapsed < SHEET_TIMEOUT_MS + 5000,
      `expected the cut near ${SHEET_TIMEOUT_MS}ms, took ${elapsed}ms`,
    );
  });
});

describe('GT-303: trusted IP extraction and model default', () => {
  function makeResBox() {
    const box = { code: 0, payload: null as unknown };
    const res = {
      status(code: number) {
        box.code = code;
        return res;
      },
      json(body: unknown) {
        box.payload = body;
      },
    };
    return { box, res };
  }

  const okFetch = async () => ({
    ok: true,
    json: async () => ({
      candidates: [{ content: { parts: [{ text: 'Mocked reply' }] } }],
    }),
  });

  it('extractClientIp prefers x-vercel-forwarded-for, then x-real-ip, then x-forwarded-for', () => {
    assert.equal(
      extractClientIp({
        'x-vercel-forwarded-for': '198.51.100.1, 10.0.0.1',
        'x-real-ip': '198.51.100.2',
        'x-forwarded-for': '198.51.100.3',
      }),
      '198.51.100.1',
    );
    assert.equal(
      extractClientIp({
        'x-real-ip': ' 198.51.100.2 ',
        'x-forwarded-for': '198.51.100.3',
      }),
      '198.51.100.2',
    );
    assert.equal(
      extractClientIp({ 'x-forwarded-for': '198.51.100.3, 10.0.0.9' }),
      '198.51.100.3',
    );
    assert.equal(
      extractClientIp({ 'x-vercel-forwarded-for': ' , ', 'x-forwarded-for': '' }),
      null,
    );
    assert.equal(extractClientIp({}), null);
  });

  it('x-vercel-forwarded-for wins over x-forwarded-for for throttling', async () => {
    const handler = createChatHandler({
      fetchFn: okFetch as never,
      env: { GEMINI_API_KEY: 'test-key' },
    });
    let lastCode = 0;
    for (let i = 0; i < 11; i += 1) {
      const { box, res } = makeResBox();
      await handler(
        {
          method: 'POST',
          headers: {
            'x-vercel-forwarded-for': '198.51.100.60',
            'x-forwarded-for': '198.51.100.61',
          },
          body: { messages: [{ role: 'user', text: `Ping ${i}` }], lang: 'en' },
        },
        res,
      );
      if (i < 10) assert.equal(box.code, 200);
      lastCode = box.code;
    }
    assert.equal(lastCode, 429);
    // The forwarded-for IP was never the throttle key, so a request
    // carrying only that header still gets through.
    const forwardedOnly = makeResBox();
    await handler(
      {
        method: 'POST',
        headers: { 'x-forwarded-for': '198.51.100.61' },
        body: { messages: [{ role: 'user', text: 'Still here' }], lang: 'en' },
      },
      forwardedOnly.res,
    );
    assert.equal(forwardedOnly.box.code, 200);
    // And the vercel IP stays throttled on its own.
    const vercelOnly = makeResBox();
    await handler(
      {
        method: 'POST',
        headers: { 'x-vercel-forwarded-for': '198.51.100.60' },
        body: { messages: [{ role: 'user', text: 'Still blocked' }], lang: 'en' },
      },
      vercelOnly.res,
    );
    assert.equal(vercelOnly.box.code, 429);
  });

  it('repeated requests with no IP headers are not throttled by a shared bucket', async () => {
    const handler = createChatHandler({
      fetchFn: okFetch as never,
      env: {},
    });
    for (let i = 0; i < 15; i += 1) {
      const { box, res } = makeResBox();
      await handler(
        {
          method: 'POST',
          headers: {},
          body: { messages: [{ role: 'user', text: `Ping ${i}` }], lang: 'en' },
        },
        res,
      );
      // No Gemini key is configured, so each request ends at 503;
      // the point is that none of them is a throttle 429.
      assert.equal(box.code, 503);
    }
  });
});

describe('GT-306: structured failure logging', () => {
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

  function makeRes() {
    const box = { code: 0, payload: null as unknown };
    const res = {
      status(code: number) {
        box.code = code;
        return res;
      },
      json(body: unknown) {
        box.payload = body;
      },
    };
    return { box, res };
  }

  it('an upstream HTTP failure logs [chat-upstream] with model and class, never user content or the upstream body', async () => {
    const cap = captureError();
    try {
      const fetchFn = async (url: string) => {
        if (url.includes('generativelanguage.googleapis.com')) {
          return {
            ok: false,
            status: 503,
            json: async () => ({ error: 'upstream body must not be logged' }),
          };
        }
        return { ok: false, status: 404, json: async () => null };
      };
      const handler = createChatHandler({
        fetchFn: fetchFn as never,
        env: { GEMINI_API_KEY: ['test', 'key'].join('-'), GEMINI_MODEL: 'test-model' },
      });
      const { box, res } = makeRes();
      await handler(
        {
          method: 'POST',
          headers: {},
          body: {
            messages: [{ role: 'user', text: 'a visitor secret question' }],
            lang: 'en',
          },
        },
        res,
      );
      assert.equal(box.code, 200);
      const payload = box.payload as { reply?: unknown; error?: unknown };
      assert.equal(payload.error, undefined, 'no raw error body may reach the widget');
      assert.equal(typeof payload.reply, 'string');
      assert.ok((payload.reply as string).includes('epimetheus.support@gmail.com'));
      const fallbackLine = cap.lines.find((l) => l.startsWith('[chat-fallback]'));
      assert.ok(fallbackLine, `expected a [chat-fallback] line, got: ${cap.lines.join(' | ')}`);
      const line = cap.lines.find((l) => l.startsWith('[chat-upstream]'));
      assert.ok(line, `expected a [chat-upstream] line, got: ${cap.lines.join(' | ')}`);
      assert.ok(line.includes('model=test-model'));
      assert.ok(line.includes('class=http_503'));
      for (const l of cap.lines) {
        assert.equal(l.includes('a visitor secret question'), false);
        assert.equal(l.includes('upstream body must not be logged'), false);
      }
    } finally {
      cap.restore();
    }
  });

  it('the durable limiter fail-open path logs at most one line per failure class per instance', async () => {
    const cap = captureError();
    try {
      const failing = async () => ({ ok: false, status: 500, json: async () => null });
      const env = {
        SUPABASE_URL: 'https://example.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
      };
      for (let i = 0; i < 3; i += 1) {
        assert.equal(
          await checkDurableThrottle(env, failing as never, 'chat', 'ip'),
          null,
        );
      }
      const lines = cap.lines.filter((l) => l.startsWith('[rate-limit-durable]'));
      assert.ok(lines.length <= 1, `expected at most one line, got: ${lines.join(' | ')}`);
      if (lines.length === 1) {
        assert.ok(lines[0].includes('class=http_error'));
      }
    } finally {
      cap.restore();
    }
  });

  it('GT-310: a mocked empty upstream reply yields the friendly fallback with no raw error body', async () => {
    const fetchFn = async (url: string) => {
      if (url.includes('generativelanguage.googleapis.com')) {
        return { ok: true, status: 200, json: async () => ({ candidates: [] }) };
      }
      return { ok: false, status: 404, json: async () => null };
    };
    const handler = createChatHandler({
      fetchFn: fetchFn as never,
      env: { GEMINI_API_KEY: 'test-key' },
    });
    const { box, res } = makeRes();
    await handler(
      {
        method: 'POST',
        headers: {},
        body: {
          messages: [{ role: 'user', text: 'How much is the deposit?' }],
          lang: 'tl',
        },
      },
      res,
    );
    assert.equal(box.code, 200);
    const payload = box.payload as { reply?: unknown; error?: unknown };
    assert.equal(payload.error, undefined);
    assert.equal(typeof payload.reply, 'string');
    assert.ok((payload.reply as string).includes('epimetheus.support@gmail.com'));
  });

  it('the system instruction carries the grounded deposit payment answer', () => {
    const instruction = buildSystemInstruction(STATIC_PRICE_BLOCK);
    assert.ok(instruction.includes('Paying the deposit'));
    assert.ok(instruction.includes('₱2,750'));
    assert.ok(instruction.includes('payment reference number'));
    assert.ok(instruction.includes('dashboard'));
    assert.ok(instruction.includes('confirms with them during setup'));
    assert.equal(instruction.toLowerCase().includes('gcash'), false);
    assert.equal(instruction.toLowerCase().includes('maya'), false);
  });
});

/*
  GT-323: one bounded retry of a failed upstream call. GT-319 probe 8
  and the first GT-320 deposit probe each hit a single transient
  fallback that cleared on a manual retry, so the handler now retries
  a failed grounded reply exactly once before answering with the
  friendly fallback. These tests pin the three shapes: fail then
  succeed returns the real answer, fail then fail returns the
  unchanged fallback text, and a first-try success is never retried.
*/
describe('GT-323: one bounded retry of a failed upstream call', () => {
  function makeRes() {
    const box = { code: 0, payload: null as unknown };
    const res = {
      status(code: number) {
        box.code = code;
        return res;
      },
      json(body: unknown) {
        box.payload = body;
      },
    };
    return { box, res };
  }

  const RECOVERED = {
    candidates: [{ content: { parts: [{ text: 'Recovered grounded reply' }] } }],
  };

  it('a failed first call followed by a success returns the real answer', async () => {
    let geminiCalls = 0;
    const fetchFn = async (url: string) => {
      if (url.includes('generativelanguage.googleapis.com')) {
        geminiCalls += 1;
        if (geminiCalls === 1) {
          return { ok: false, status: 503, json: async () => ({}) };
        }
        return { ok: true, status: 200, json: async () => RECOVERED };
      }
      return { ok: false, status: 404, json: async () => null };
    };
    const handler = createChatHandler({
      fetchFn: fetchFn as never,
      env: { GEMINI_API_KEY: 'test-key' },
    });
    const { box, res } = makeRes();
    await handler(
      {
        method: 'POST',
        headers: {},
        body: {
          messages: [{ role: 'user', text: 'How much is the deposit?' }],
          lang: 'en',
        },
      },
      res,
    );
    assert.equal(box.code, 200);
    assert.deepEqual(box.payload, { reply: 'Recovered grounded reply' });
    assert.equal(geminiCalls, 2, 'exactly one retry may reach the upstream');
  });

  it('a thrown first call followed by a success also returns the real answer', async () => {
    let geminiCalls = 0;
    const fetchFn = async (url: string) => {
      if (url.includes('generativelanguage.googleapis.com')) {
        geminiCalls += 1;
        if (geminiCalls === 1) {
          throw new Error('socket reset');
        }
        return { ok: true, status: 200, json: async () => RECOVERED };
      }
      return { ok: false, status: 404, json: async () => null };
    };
    const handler = createChatHandler({
      fetchFn: fetchFn as never,
      env: { GEMINI_API_KEY: 'test-key' },
    });
    const { box, res } = makeRes();
    await handler(
      {
        method: 'POST',
        headers: {},
        body: {
          messages: [{ role: 'user', text: 'How much is the deposit?' }],
          lang: 'en',
        },
      },
      res,
    );
    assert.equal(box.code, 200);
    assert.deepEqual(box.payload, { reply: 'Recovered grounded reply' });
    assert.equal(geminiCalls, 2, 'exactly one retry may reach the upstream');
  });

  it('an empty first reply followed by a success returns the real answer', async () => {
    let geminiCalls = 0;
    const fetchFn = async (url: string) => {
      if (url.includes('generativelanguage.googleapis.com')) {
        geminiCalls += 1;
        if (geminiCalls === 1) {
          return { ok: true, status: 200, json: async () => ({ candidates: [] }) };
        }
        return { ok: true, status: 200, json: async () => RECOVERED };
      }
      return { ok: false, status: 404, json: async () => null };
    };
    const handler = createChatHandler({
      fetchFn: fetchFn as never,
      env: { GEMINI_API_KEY: 'test-key' },
    });
    const { box, res } = makeRes();
    await handler(
      {
        method: 'POST',
        headers: {},
        body: {
          messages: [{ role: 'user', text: 'How much is the deposit?' }],
          lang: 'en',
        },
      },
      res,
    );
    assert.equal(box.code, 200);
    assert.deepEqual(box.payload, { reply: 'Recovered grounded reply' });
    assert.equal(geminiCalls, 2, 'exactly one retry may reach the upstream');
  });

  it('two failed calls return the unchanged friendly fallback', async () => {
    let geminiCalls = 0;
    const fetchFn = async (url: string) => {
      if (url.includes('generativelanguage.googleapis.com')) {
        geminiCalls += 1;
        return { ok: false, status: 503, json: async () => ({}) };
      }
      return { ok: false, status: 404, json: async () => null };
    };
    const handler = createChatHandler({
      fetchFn: fetchFn as never,
      env: { GEMINI_API_KEY: 'test-key' },
    });
    const { box, res } = makeRes();
    await handler(
      {
        method: 'POST',
        headers: {},
        body: {
          messages: [{ role: 'user', text: 'How much is the deposit?' }],
          lang: 'en',
        },
      },
      res,
    );
    assert.equal(box.code, 200);
    assert.deepEqual(box.payload, { reply: UPSTREAM_FALLBACK_REPLY.en });
    assert.equal(geminiCalls, 2, 'the retry is bounded at exactly one extra call');
  });

  it('a first-call success is never retried', async () => {
    let geminiCalls = 0;
    const fetchFn = async (url: string) => {
      if (url.includes('generativelanguage.googleapis.com')) {
        geminiCalls += 1;
        return { ok: true, status: 200, json: async () => RECOVERED };
      }
      return { ok: false, status: 404, json: async () => null };
    };
    const handler = createChatHandler({
      fetchFn: fetchFn as never,
      env: { GEMINI_API_KEY: 'test-key' },
    });
    const { box, res } = makeRes();
    await handler(
      {
        method: 'POST',
        headers: {},
        body: {
          messages: [{ role: 'user', text: 'How much is the deposit?' }],
          lang: 'en',
        },
      },
      res,
    );
    assert.equal(box.code, 200);
    assert.deepEqual(box.payload, { reply: 'Recovered grounded reply' });
    assert.equal(geminiCalls, 1, 'a healthy upstream sees exactly one call');
  });
});


describe('reply polish', () => {
  it('fixes brand misspellings and em dashes from the model', () => {
    assert.equal(normalizeReply('Chatsuchi and Chatski — ready'), 'Chatsuki and Chatsuki, ready');
  });
  it('detects Taglish questions in English mode', () => {
    assert.equal(looksTaglish('Magkano po ang pilot at paano magsimula?'), true);
    assert.equal(looksTaglish('How much is the pilot?'), false);
  });
});

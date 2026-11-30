import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  SHEET_TIMEOUT_MS,
  STATIC_PRICE_BLOCK,
  UPSTREAM_TIMEOUT_MS,
  buildSystemInstruction,
  createChatHandler,
  fetchWithTimeout,
  formatSheetPriceBlock,
  loadLivePriceBlock,
  maxDuration,
  replyLanguageLine,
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
    assert.ok(!instruction.includes('—'));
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
    assert.equal(instruction.includes('—'), false);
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

  it('the handler cuts a hung Gemini call at the upstream deadline and answers 502', async () => {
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
    assert.equal(statusCode, 502);
    assert.deepEqual(payload, { error: 'upstream' });
    assert.ok(
      elapsed >= UPSTREAM_TIMEOUT_MS - 500 && elapsed < UPSTREAM_TIMEOUT_MS + 5000,
      `expected the cut near ${UPSTREAM_TIMEOUT_MS}ms, took ${elapsed}ms`,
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

  it('uses the earliest business and its active items', async () => {
    const fetchFn = fakeFetch({
      '/businesses?': { ok: true, body: [{ id: 'biz-1' }] },
      '/price_sheet_items?': {
        ok: true,
        body: [{ name: 'Haircut', price: 350, unit: 'per head' }],
      },
    });
    const block = await loadLivePriceBlock(ENV, fetchFn);
    assert.ok(block);
    assert.ok(block.includes('- Haircut: ₱350 per head'));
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

  it('returns null when there is no business or the sheet is empty', async () => {
    const noBusiness = fakeFetch({ '/businesses?': { ok: true, body: [] } });
    assert.equal(await loadLivePriceBlock(ENV, noBusiness), null);
    const emptySheet = fakeFetch({
      '/businesses?': { ok: true, body: [{ id: 'biz-1' }] },
      '/price_sheet_items?': { ok: true, body: [] },
    });
    assert.equal(await loadLivePriceBlock(ENV, emptySheet), null);
  });

  it('returns null on HTTP failure or a thrown fetch', async () => {
    const failing = fakeFetch({ '/businesses?': { ok: false, body: null } });
    assert.equal(await loadLivePriceBlock(ENV, failing), null);
    const throwing: SheetFetch = async () => {
      throw new Error('network down');
    };
    assert.equal(await loadLivePriceBlock(ENV, throwing), null);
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

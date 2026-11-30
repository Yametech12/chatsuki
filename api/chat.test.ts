import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  STATIC_PRICE_BLOCK,
  buildSystemInstruction,
  formatSheetPriceBlock,
  loadLivePriceBlock,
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

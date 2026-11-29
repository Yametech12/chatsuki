import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  disconnectConnection,
  listActivePriceItems,
  listConnections,
  mapPriceSheetItemRowToDemoItem,
  updatePriceItem,
  type PriceSheetItemRow,
} from './data';

type Row = Record<string, unknown>;

interface RecordedCall {
  table: string;
  selectColumns: string | null;
  operation: string;
  payload: Row | null;
}

class FakeBuilder implements PromiseLike<{ data: unknown; error: null }> {
  table: string;
  store: Map<string, Row[]>;
  calls: RecordedCall[];
  operation = 'select';
  payload: Row | null = null;
  selectColumns: string | null = null;
  filters: Array<{ column: string; value: unknown }> = [];
  orderColumn: string | null = null;

  constructor(table: string, store: Map<string, Row[]>, calls: RecordedCall[]) {
    this.table = table;
    this.store = store;
    this.calls = calls;
  }

  select(columns = '*') {
    this.selectColumns = columns;
    return this;
  }

  eq(column: string, value: unknown) {
    this.filters.push({ column, value });
    return this;
  }

  order(column: string) {
    this.orderColumn = column;
    return this;
  }

  insert(payload: Row) {
    this.operation = 'insert';
    this.payload = payload;
    return this;
  }

  update(payload: Row) {
    this.operation = 'update';
    this.payload = payload;
    return this;
  }

  upsert(payload: Row) {
    this.operation = 'upsert';
    this.payload = payload;
    return this;
  }

  private rows(): Row[] {
    if (!this.store.has(this.table)) this.store.set(this.table, []);
    return this.store.get(this.table) as Row[];
  }

  private matches(row: Row): boolean {
    return this.filters.every((f) => row[f.column] === f.value);
  }

  private project(row: Row): Row {
    if (!this.selectColumns || this.selectColumns === '*') return { ...row };
    const cols = this.selectColumns.split(',').map((c) => c.trim()).filter(Boolean);
    const out: Row = {};
    for (const col of cols) out[col] = row[col] ?? null;
    return out;
  }

  private execute(): { data: unknown; error: null } {
    this.calls.push({
      table: this.table,
      selectColumns: this.selectColumns,
      operation: this.operation,
      payload: this.payload,
    });
    const rows = this.rows();
    if (this.operation === 'insert' && this.payload) {
      const row: Row = {
        id: `fake-${rows.length + 1}`,
        created_at: '2026-11-29T00:00:00.000Z',
        updated_at: '2026-11-29T00:00:00.000Z',
        ...this.payload,
      };
      rows.push(row);
      return { data: this.project(row), error: null };
    }
    if (this.operation === 'upsert' && this.payload) {
      const payload = this.payload;
      const existing = rows.find(
        (r) => r.business_id === payload.business_id && r.type === payload.type,
      );
      if (existing) {
        Object.assign(existing, payload);
        return { data: this.project(existing), error: null };
      }
      const row: Row = {
        id: `fake-${rows.length + 1}`,
        created_at: '2026-11-29T00:00:00.000Z',
        updated_at: '2026-11-29T00:00:00.000Z',
        ...payload,
      };
      rows.push(row);
      return { data: this.project(row), error: null };
    }
    if (this.operation === 'update' && this.payload) {
      const matched = rows.filter((r) => this.matches(r));
      for (const row of matched) Object.assign(row, this.payload);
      return { data: matched.map((r) => this.project(r)), error: null };
    }
    let matched = rows.filter((r) => this.matches(r));
    if (this.orderColumn) {
      const col = this.orderColumn;
      matched = [...matched].sort((a, b) => Number(a[col] ?? 0) - Number(b[col] ?? 0));
    }
    return { data: matched.map((r) => this.project(r)), error: null };
  }

  private executeSingle(): { data: unknown; error: null } {
    const result = this.execute();
    if (Array.isArray(result.data)) {
      return { data: result.data[0] ?? null, error: null };
    }
    return result;
  }

  single() {
    return Promise.resolve(this.executeSingle());
  }

  maybeSingle() {
    return Promise.resolve(this.executeSingle());
  }

  then<TResult1 = { data: unknown; error: null }, TResult2 = never>(
    onfulfilled?:
      | ((value: { data: unknown; error: null }) => TResult1 | PromiseLike<TResult1>)
      | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return Promise.resolve(this.execute()).then(onfulfilled, onrejected);
  }
}

function createFakeClient(seed: Record<string, Row[]>) {
  const store = new Map<string, Row[]>();
  for (const [table, rows] of Object.entries(seed)) {
    store.set(table, rows.map((r) => ({ ...r })));
  }
  const calls: RecordedCall[] = [];
  const client = {
    from(table: string) {
      return new FakeBuilder(table, store, calls);
    },
  };
  return { client: client as unknown as SupabaseClient, store, calls };
}

const priceRow = (overrides: Partial<PriceSheetItemRow> = {}): Row => ({
  id: 'item-1',
  business_id: 'biz-1',
  name: 'Barista Tasting Set (2 pax)',
  description: null,
  price: 1500,
  currency: 'PHP',
  unit: null,
  group_label: null,
  sort_order: 0,
  is_active: true,
  created_at: '2026-11-29T00:00:00.000Z',
  updated_at: '2026-11-29T00:00:00.000Z',
  ...overrides,
});

test('mapPriceSheetItemRowToDemoItem maps id, name and numeric price', () => {
  const mapped = mapPriceSheetItemRowToDemoItem(priceRow() as unknown as PriceSheetItemRow);
  assert.deepEqual(mapped, { id: 'item-1', name: 'Barista Tasting Set (2 pax)', price: 1500 });
});

test('listActivePriceItems returns only active items for the business, in sort order', async () => {
  const { client } = createFakeClient({
    price_sheet_items: [
      priceRow({ id: 'b', name: 'B', sort_order: 2 }),
      priceRow({ id: 'a', name: 'A', sort_order: 1 }),
      priceRow({ id: 'off', name: 'Off', sort_order: 0, is_active: false }),
      priceRow({ id: 'other', business_id: 'biz-2', name: 'Other' }),
    ],
  });
  const items = await listActivePriceItems(client, 'biz-1');
  assert.deepEqual(items.map((i) => i.id), ['a', 'b']);
});

test('updatePriceItem is scoped by business: a same-id row in another business is untouched', async () => {
  const { client, store } = createFakeClient({
    price_sheet_items: [
      priceRow({ id: 'shared-id', business_id: 'biz-1', name: 'Mine' }),
      priceRow({ id: 'shared-id', business_id: 'biz-2', name: 'Theirs' }),
    ],
  });
  const updated = await updatePriceItem(client, 'biz-1', 'shared-id', { price: 999 });
  assert.equal(updated.price, 999);
  assert.equal(updated.business_id, 'biz-1');
  const rows = store.get('price_sheet_items') as Row[];
  const theirs = rows.find((r) => r.business_id === 'biz-2');
  assert.equal(theirs?.price, 1500);
});

test('listConnections never selects access_token', async () => {
  const { client, calls } = createFakeClient({
    connections: [
      {
        id: 'conn-1',
        business_id: 'biz-1',
        type: 'facebook_page',
        status: 'connected',
        external_id: 'page-1',
        external_label: 'Page One',
        access_token: 'secret-token',
        token_expires_at: '2026-12-01T00:00:00.000Z',
        metadata: {},
        connected_at: '2026-11-29T00:00:00.000Z',
        created_at: '2026-11-29T00:00:00.000Z',
        updated_at: '2026-11-29T00:00:00.000Z',
      },
    ],
  });
  const connections = await listConnections(client, 'biz-1');
  assert.equal(connections.length, 1);
  assert.equal('access_token' in connections[0], false);
  const selectCall = calls.find((c) => c.table === 'connections');
  assert.ok(selectCall);
  assert.equal((selectCall.selectColumns ?? '').includes('access_token'), false);
});

test('disconnectConnection sets disconnected and clears token fields', async () => {
  const { client, store } = createFakeClient({
    connections: [
      {
        id: 'conn-1',
        business_id: 'biz-1',
        type: 'telegram',
        status: 'connected',
        external_id: 'chat-1',
        external_label: 'Alerts',
        access_token: 'secret-token',
        token_expires_at: '2026-12-01T00:00:00.000Z',
        metadata: {},
        connected_at: '2026-11-29T00:00:00.000Z',
        created_at: '2026-11-29T00:00:00.000Z',
        updated_at: '2026-11-29T00:00:00.000Z',
      },
    ],
  });
  const result = await disconnectConnection(client, 'biz-1', 'telegram');
  assert.equal(result.status, 'disconnected');
  assert.equal(result.token_expires_at, null);
  assert.equal('access_token' in result, false);
  const stored = (store.get('connections') as Row[])[0];
  assert.equal(stored.status, 'disconnected');
  assert.equal(stored.access_token, null);
  assert.equal(stored.token_expires_at, null);
});

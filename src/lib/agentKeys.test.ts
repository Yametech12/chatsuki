import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  AGENT_KEY_PUBLIC_COLUMNS,
  createAgentKey,
  generateAgentKey,
  hashAgentKey,
  listAgentKeys,
  revokeAgentKey,
} from './agentKeys';

/*
  GT-331: the fake client below follows the FakeBuilder pattern in
  data.test.ts (a recording, in-memory supabase-js stand-in), so the
  request shaping of the agentKeys data functions is pinned the same
  way the data.ts functions are.
*/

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
  orderAscending = true;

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

  order(column: string, options?: { ascending?: boolean }) {
    this.orderColumn = column;
    this.orderAscending = options?.ascending !== false;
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
        created_at: '2026-12-06T00:00:00.000Z',
        revoked_at: null,
        last_used_at: null,
        ...this.payload,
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
      const direction = this.orderAscending ? 1 : -1;
      matched = [...matched].sort((a, b) => {
        const av = String(a[col] ?? '');
        const bv = String(b[col] ?? '');
        return (av < bv ? -1 : av > bv ? 1 : 0) * direction;
      });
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

const keyRow = (overrides: Row = {}): Row => ({
  id: 'key-1',
  business_id: 'biz-1',
  key_hash: 'stored-hash-never-read-by-the-ui',
  label: 'Booking agent',
  created_at: '2026-12-01T00:00:00.000Z',
  revoked_at: null,
  last_used_at: null,
  ...overrides,
});

test('generateAgentKey returns a ck_ key with a 48-character base62 body', () => {
  const key = generateAgentKey();
  assert.equal(key.length, 51);
  assert.match(key, /^ck_[A-Za-z0-9]{48}$/);
});

test('generateAgentKey returns a different key on each call', () => {
  const seen = new Set(Array.from({ length: 50 }, () => generateAgentKey()));
  assert.equal(seen.size, 50);
});

test('hashAgentKey matches the SHA-256 hex the Agent API computes', async () => {
  // Node: createHash('sha256').update('ck_test-vector-331', 'utf8').digest('hex')
  assert.equal(
    await hashAgentKey('ck_test-vector-331'),
    'da6d9e10c295e3bc33b63305c095cbe0c1028964020b61b180b6c6e5d36c2b34',
  );
  // The empty-string vector pins the encoding and hex casing too.
  assert.equal(
    await hashAgentKey(''),
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
  );
});

test('listAgentKeys reads only the public columns, scoped to the business, newest first', async () => {
  const { client, calls } = createFakeClient({
    agent_api_keys: [
      keyRow({ id: 'old', created_at: '2026-12-01T00:00:00.000Z' }),
      keyRow({ id: 'new', created_at: '2026-12-05T00:00:00.000Z' }),
      keyRow({ id: 'other', business_id: 'biz-2' }),
    ],
  });
  const rows = await listAgentKeys(client, 'biz-1');
  assert.deepEqual(
    rows.map((row) => row.id),
    ['new', 'old'],
  );
  assert.equal(calls.length, 1);
  assert.equal(calls[0].table, 'agent_api_keys');
  assert.equal(calls[0].selectColumns, AGENT_KEY_PUBLIC_COLUMNS);
  assert.ok(!AGENT_KEY_PUBLIC_COLUMNS.includes('key_hash'));
  for (const row of rows) {
    assert.ok(!('key_hash' in row), 'listAgentKeys must never surface key_hash');
  }
});

test('createAgentKey stores only the hash and returns the raw key once', async () => {
  const { client, store, calls } = createFakeClient({ agent_api_keys: [] });
  const { key, rawKey } = await createAgentKey(client, 'biz-1', '  Front desk agent  ');
  assert.match(rawKey, /^ck_[A-Za-z0-9]{48}$/);
  const insert = calls.find((call) => call.operation === 'insert');
  assert.ok(insert);
  assert.equal(insert.table, 'agent_api_keys');
  assert.equal(insert.payload?.business_id, 'biz-1');
  assert.equal(insert.payload?.label, 'Front desk agent');
  assert.equal(insert.payload?.key_hash, await hashAgentKey(rawKey));
  assert.notEqual(insert.payload?.key_hash, rawKey);
  const stored = (store.get('agent_api_keys') ?? [])[0];
  assert.ok(stored);
  assert.ok(!Object.values(stored).includes(rawKey), 'the raw key must never be stored');
  assert.ok(!('key_hash' in key), 'the returned row must not carry key_hash');
  assert.equal(key.label, 'Front desk agent');
});

test('createAgentKey stores a null label when none is given', async () => {
  const { client, calls } = createFakeClient({ agent_api_keys: [] });
  await createAgentKey(client, 'biz-1', '   ');
  const insert = calls.find((call) => call.operation === 'insert');
  assert.ok(insert);
  assert.equal(insert.payload?.label, null);
});

test('revokeAgentKey stamps revoked_at through an update, never a delete', async () => {
  const { client, calls } = createFakeClient({
    agent_api_keys: [keyRow({ id: 'key-9' })],
  });
  const updated = await revokeAgentKey(client, 'key-9');
  assert.equal(updated.id, 'key-9');
  assert.equal(typeof updated.revoked_at, 'string');
  assert.ok(!Number.isNaN(Date.parse(updated.revoked_at as string)));
  const update = calls.find((call) => call.operation === 'update');
  assert.ok(update);
  assert.equal(update.table, 'agent_api_keys');
  assert.equal(typeof update.payload?.revoked_at, 'string');
  assert.ok(!calls.some((call) => call.operation === 'delete'));
});

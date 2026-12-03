import test from 'node:test';
import assert from 'node:assert/strict';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  disconnectConnection,
  getSubscription,
  listActivePriceItems,
  listConnections,
  listLeads,
  listOrders,
  listOwnOrders,
  mapPriceSheetItemRowToDemoItem,
  markOrderDepositPaid,
  resolveOperatorAccess,
  saveOrderPaymentReference,
  updateBookingStatus,
  updateBusinessPilotConfirmed,
  updateBusinessSlug,
  updateLeadStatus,
  updateOrderStatus,
  updatePriceItem,
  type PriceSheetItemRow,
} from './data';
import { confirmPilotViaApi } from './pilotConfirm';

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
        access_token_ref: 'vault-ref-1',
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
  /* GT-308: the fallback path nulls the Vault reference too. */
  assert.equal(stored.access_token_ref, null);
  assert.equal(stored.token_expires_at, null);
});

const leadRow = (overrides: Row = {}): Row => ({
  id: 'lead-1',
  created_at: '2026-12-01T00:00:00.000Z',
  name: 'Ana Reyes',
  mobile: '09171234567',
  business_type: 'Salon',
  schedule: 'Weekday mornings',
  language: 'en',
  source: 'site-widget',
  status: 'new',
  ...overrides,
});

const orderRow = (overrides: Row = {}): Row => ({
  id: 'order-1',
  created_at: '2026-12-01T00:00:00.000Z',
  contact_name: 'Ana Reyes',
  mobile: '09171234567',
  business_name: 'Ana Salon',
  business_type: 'Salon',
  plan: 'pilot',
  plan_price: 5500,
  deposit_due: 2750,
  status: 'new',
  source: 'site-order-intake',
  ...overrides,
});

const bookingRow = (overrides: Row = {}): Row => ({
  id: 'booking-1',
  business_id: 'biz-1',
  price_sheet_item_id: null,
  service_name: 'Haircut',
  customer_name: 'Ana Reyes',
  customer_mobile: '09171234567',
  scheduled_for: '2026-12-03T01:00:00.000Z',
  status: 'pending',
  source: 'desk',
  messenger_psid: null,
  calendar_event_id: null,
  sheet_row_ref: null,
  telegram_alert_sent_at: null,
  reminder_sent_at: null,
  notes: null,
  created_at: '2026-12-01T00:00:00.000Z',
  updated_at: '2026-12-01T00:00:00.000Z',
  ...overrides,
});

function createErrorClient() {
  const failure = new Error('supabase boom');
  const builder = {
    select() {
      return this;
    },
    eq() {
      return this;
    },
    order() {
      return this;
    },
    update() {
      return this;
    },
    single() {
      return Promise.resolve({ data: null, error: failure });
    },
    then<TResult1 = { data: unknown; error: unknown }, TResult2 = never>(
      onfulfilled?:
        | ((value: { data: unknown; error: unknown }) => TResult1 | PromiseLike<TResult1>)
        | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
    ): Promise<TResult1 | TResult2> {
      return Promise.resolve({ data: null, error: failure }).then(onfulfilled, onrejected);
    },
  };
  return { from: () => builder } as unknown as SupabaseClient;
}

test('listLeads reads the leads table and returns its rows', async () => {
  const { client, calls } = createFakeClient({
    leads: [leadRow(), leadRow({ id: 'lead-2', name: 'Ben Cruz', status: 'follow_up' })],
  });
  const leads = await listLeads(client);
  assert.equal(leads.length, 2);
  assert.equal(leads[0].name, 'Ana Reyes');
  assert.equal(leads[1].status, 'follow_up');
  const call = calls.find((c) => c.table === 'leads');
  assert.ok(call);
  assert.equal(call.operation, 'select');
});

test('listOrders reads the orders table and returns its rows', async () => {
  const { client, calls } = createFakeClient({
    orders: [orderRow(), orderRow({ id: 'order-2', plan: 'regular', plan_price: 12000 })],
  });
  const orders = await listOrders(client);
  assert.equal(orders.length, 2);
  assert.equal(orders[0].plan_price, 5500);
  assert.equal(orders[1].plan, 'regular');
  const call = calls.find((c) => c.table === 'orders');
  assert.ok(call);
  assert.equal(call.operation, 'select');
});

test('updateLeadStatus updates only the targeted lead with the status payload', async () => {
  const { client, store, calls } = createFakeClient({
    leads: [leadRow(), leadRow({ id: 'lead-2', name: 'Ben Cruz' })],
  });
  const updated = await updateLeadStatus(client, 'lead-1', 'follow_up');
  assert.equal(updated.status, 'follow_up');
  const rows = store.get('leads') as Row[];
  assert.equal(rows.find((r) => r.id === 'lead-1')?.status, 'follow_up');
  assert.equal(rows.find((r) => r.id === 'lead-2')?.status, 'new');
  const call = calls.find((c) => c.table === 'leads' && c.operation === 'update');
  assert.ok(call);
  assert.deepEqual(call.payload, { status: 'follow_up' });
});

test('updateOrderStatus updates only the targeted order with the status payload', async () => {
  const { client, store, calls } = createFakeClient({
    orders: [orderRow(), orderRow({ id: 'order-2' })],
  });
  const updated = await updateOrderStatus(client, 'order-2', 'closed');
  assert.equal(updated.status, 'closed');
  const rows = store.get('orders') as Row[];
  assert.equal(rows.find((r) => r.id === 'order-1')?.status, 'new');
  assert.equal(rows.find((r) => r.id === 'order-2')?.status, 'closed');
  const call = calls.find((c) => c.table === 'orders' && c.operation === 'update');
  assert.ok(call);
  assert.deepEqual(call.payload, { status: 'closed' });
});

test('updateBookingStatus updates only the targeted booking with the status payload', async () => {
  const { client, store, calls } = createFakeClient({
    bookings: [bookingRow(), bookingRow({ id: 'booking-2' })],
  });
  const updated = await updateBookingStatus(client, 'booking-1', 'confirmed');
  assert.equal(updated.status, 'confirmed');
  const rows = store.get('bookings') as Row[];
  assert.equal(rows.find((r) => r.id === 'booking-1')?.status, 'confirmed');
  assert.equal(rows.find((r) => r.id === 'booking-2')?.status, 'pending');
  const call = calls.find((c) => c.table === 'bookings' && c.operation === 'update');
  assert.ok(call);
  assert.deepEqual(call.payload, { status: 'confirmed' });
});

test('GT-302: updateBusinessPilotConfirmed writes the timestamp to the business row only', async () => {
  const businessRow = (overrides: Row = {}): Row => ({
    id: 'biz-1',
    owner_id: 'user-1',
    name: 'Kape Kalma Cafe',
    category: 'Cafe',
    facebook_page_id: null,
    facebook_page_name: null,
    timezone: 'Asia/Manila',
    opening_hours: {},
    is_active: true,
    pilot_confirmed_at: null,
    created_at: '2026-11-29T00:00:00.000Z',
    updated_at: '2026-11-29T00:00:00.000Z',
    ...overrides,
  });
  const { client, store, calls } = createFakeClient({
    businesses: [businessRow(), businessRow({ id: 'biz-2' })],
  });
  const updated = await updateBusinessPilotConfirmed(
    client,
    'biz-1',
    '2026-12-03T05:30:00.000Z',
  );
  assert.equal(updated.pilot_confirmed_at, '2026-12-03T05:30:00.000Z');
  const rows = store.get('businesses') as Row[];
  assert.equal(rows.find((r) => r.id === 'biz-1')?.pilot_confirmed_at, '2026-12-03T05:30:00.000Z');
  assert.equal(rows.find((r) => r.id === 'biz-2')?.pilot_confirmed_at, null);
  const call = calls.find((c) => c.table === 'businesses' && c.operation === 'update');
  assert.ok(call);
  assert.deepEqual(call.payload, { pilot_confirmed_at: '2026-12-03T05:30:00.000Z' });
});

const connectionRow = (overrides: Row = {}): Row => ({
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
  ...overrides,
});

test('GT-303: disconnectConnection prefers the Vault-purging RPC when available', async () => {
  const { client, store } = createFakeClient({
    connections: [connectionRow()],
  });
  const rpcCalls: Array<{ fn: string; args: unknown }> = [];
  const rpcClient = client as unknown as Record<string, unknown>;
  rpcClient.rpc = (fn: string, args: unknown) => {
    rpcCalls.push({ fn, args });
    const stored = (store.get('connections') as Row[])[0];
    stored.status = 'disconnected';
    stored.access_token = null;
    stored.token_expires_at = null;
    return Promise.resolve({ data: null, error: null });
  };
  const result = await disconnectConnection(client, 'biz-1', 'telegram');
  assert.equal(rpcCalls.length, 1);
  assert.equal(rpcCalls[0].fn, 'owner_disconnect_connection');
  assert.deepEqual(rpcCalls[0].args, { p_business_id: 'biz-1', p_type: 'telegram' });
  assert.equal(result.status, 'disconnected');
  assert.equal(result.token_expires_at, null);
  assert.equal('access_token' in result, false);
});

test('GT-303: disconnectConnection falls back to the direct update when the RPC errors', async () => {
  const { client, store } = createFakeClient({
    connections: [connectionRow()],
  });
  const rpcClient = client as unknown as Record<string, unknown>;
  rpcClient.rpc = () =>
    Promise.resolve({ data: null, error: { message: 'rpc unavailable' } });
  const result = await disconnectConnection(client, 'biz-1', 'telegram');
  assert.equal(result.status, 'disconnected');
  assert.equal(result.token_expires_at, null);
  const stored = (store.get('connections') as Row[])[0];
  assert.equal(stored.status, 'disconnected');
  assert.equal(stored.access_token, null);
});

test('GT-303: getSubscription returns the row, and null when there is none', async () => {
  const subscription = {
    id: 'sub-1',
    business_id: 'biz-1',
    plan: 'pilot',
    status: 'pilot_pending',
    setup_fee_php: 5500,
    pilot_confirmed_at: '2026-12-03T05:30:00.000Z',
    created_at: '2026-12-01T00:00:00.000Z',
    updated_at: '2026-12-01T00:00:00.000Z',
  };
  const { client } = createFakeClient({ subscriptions: [subscription] });
  const row = await getSubscription(client, 'biz-1');
  assert.equal(row?.id, 'sub-1');
  assert.equal(row?.pilot_confirmed_at, '2026-12-03T05:30:00.000Z');
  assert.equal(await getSubscription(client, 'biz-2'), null);
});

test('GT-303: resolveOperatorAccess is true only for an operator profile', async () => {
  const operator = createFakeClient({
    profiles: [{ id: 'user-1', is_operator: true }],
  });
  assert.equal(await resolveOperatorAccess(operator.client, 'user-1'), true);

  const plain = createFakeClient({
    profiles: [{ id: 'user-1', is_operator: false }],
  });
  assert.equal(await resolveOperatorAccess(plain.client, 'user-1'), false);

  const missing = createFakeClient({ profiles: [] });
  assert.equal(await resolveOperatorAccess(missing.client, 'user-1'), false);

  assert.equal(await resolveOperatorAccess(createErrorClient(), 'user-1'), false);
});

test('GT-303: confirmPilotViaApi posts to /api/pilot with the bearer token', async () => {
  const seen: Array<{ url: string; init: RequestInit | undefined }> = [];
  const fetchFn = (async (url: string, init?: RequestInit) => {
    seen.push({ url, init });
    return {
      status: 200,
      json: () =>
        Promise.resolve({ ok: true, subscription: { id: 'sub-1', plan: 'pilot' } }),
    } as Response;
  }) as typeof fetch;
  const result = await confirmPilotViaApi({ fetchFn }, 'token-123', 'biz-1', 'pilot');
  assert.deepEqual(result, { ok: true, subscription: { id: 'sub-1', plan: 'pilot' } });
  assert.equal(seen.length, 1);
  assert.equal(seen[0].url, '/api/pilot');
  const headers = (seen[0].init?.headers ?? {}) as Record<string, string>;
  assert.equal(headers.Authorization, 'Bearer token-123');
  assert.equal(headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(String(seen[0].init?.body)), {
    businessId: 'biz-1',
    plan: 'pilot',
  });
});

test('GT-303: confirmPilotViaApi maps a 503 to ok:false with the status', async () => {
  const fetchFn = (async () =>
    ({
      status: 503,
      json: () => Promise.resolve({ ok: false }),
    }) as Response) as typeof fetch;
  const result = await confirmPilotViaApi(
    { fetchFn, apiBase: 'https://example.test' },
    'token-123',
    'biz-1',
    'regular',
  );
  assert.deepEqual(result, { ok: false, status: 503 });
});

test('GT-303: confirmPilotViaApi maps a throwing fetch to status 0', async () => {
  const fetchFn = (async () => {
    throw new Error('network down');
  }) as typeof fetch;
  const result = await confirmPilotViaApi({ fetchFn }, 'token-123', 'biz-1', 'pilot');
  assert.deepEqual(result, { ok: false, status: 0 });
});

test('pipeline helpers propagate supabase errors', async () => {
  const client = createErrorClient();
  await assert.rejects(() => listLeads(client), /supabase boom/);
  await assert.rejects(() => listOrders(client), /supabase boom/);
  await assert.rejects(() => updateLeadStatus(client, 'lead-1', 'closed'), /supabase boom/);
  await assert.rejects(() => updateOrderStatus(client, 'order-1', 'closed'), /supabase boom/);
  await assert.rejects(() => updateBookingStatus(client, 'booking-1', 'no_show'), /supabase boom/);
});

const gt306OrderRow = (overrides: Row = {}): Row => ({
  id: 'order-1',
  created_at: '2026-12-03T00:00:00.000Z',
  contact_name: 'Ana Santos',
  mobile: '09175550148',
  business_name: 'Kape Kalma Cafe',
  business_type: 'Cafe',
  plan: 'pilot',
  plan_price: 5500,
  deposit_due: 2750,
  status: 'new',
  source: 'api-pilot',
  owner_id: 'user-1',
  payment_reference: null,
  deposit_paid_at: null,
  ...overrides,
});

test('GT-306: updateBusinessSlug writes the slug to the target business only', async () => {
  const businessRow = (overrides: Row = {}): Row => ({
    id: 'biz-1',
    owner_id: 'user-1',
    name: 'Kape Kalma Cafe',
    category: 'Cafe',
    facebook_page_id: null,
    facebook_page_name: null,
    timezone: 'Asia/Manila',
    opening_hours: {},
    is_active: true,
    pilot_confirmed_at: null,
    slug: null,
    created_at: '2026-11-29T00:00:00.000Z',
    updated_at: '2026-11-29T00:00:00.000Z',
    ...overrides,
  });
  const { client, store, calls } = createFakeClient({
    businesses: [businessRow(), businessRow({ id: 'biz-2', slug: 'other-desk' })],
  });
  const updated = await updateBusinessSlug(client, 'biz-1', 'kape-kalma');
  assert.equal(updated.slug, 'kape-kalma');
  const rows = store.get('businesses') as Row[];
  assert.equal(rows.find((r) => r.id === 'biz-1')?.slug, 'kape-kalma');
  assert.equal(rows.find((r) => r.id === 'biz-2')?.slug, 'other-desk');
  const call = calls.find((c) => c.table === 'businesses' && c.operation === 'update');
  assert.ok(call);
  assert.deepEqual(call.payload, { slug: 'kape-kalma' });
});

test('GT-306: updateBusinessSlug propagates errors so the dashboard can map 23505', async () => {
  const client = createErrorClient();
  await assert.rejects(() => updateBusinessSlug(client, 'biz-1', 'kape-kalma'), /supabase boom/);
});

test('GT-306: listOwnOrders returns only the owner orders', async () => {
  const { client } = createFakeClient({
    orders: [
      gt306OrderRow({ id: 'mine-1' }),
      gt306OrderRow({ id: 'mine-2', plan: 'regular', plan_price: 12000, deposit_due: null }),
      gt306OrderRow({ id: 'theirs', owner_id: 'user-2' }),
      gt306OrderRow({ id: 'anon', owner_id: null }),
    ],
  });
  const rows = await listOwnOrders(client, 'user-1');
  assert.deepEqual(rows.map((r) => r.id).sort(), ['mine-1', 'mine-2']);
});

test('GT-306: saveOrderPaymentReference calls the owner RPC with the order id and reference', async () => {
  const { client } = createFakeClient({ orders: [gt306OrderRow()] });
  const rpcCalls: Array<{ fn: string; args: unknown }> = [];
  const rpcClient = client as unknown as Record<string, unknown>;
  rpcClient.rpc = (fn: string, args: unknown) => {
    rpcCalls.push({ fn, args });
    return Promise.resolve({ data: null, error: null });
  };
  await saveOrderPaymentReference(client, 'order-1', 'REF-2026-12345');
  assert.equal(rpcCalls.length, 1);
  assert.equal(rpcCalls[0].fn, 'owner_set_order_payment_reference');
  assert.deepEqual(rpcCalls[0].args, {
    p_order_id: 'order-1',
    p_reference: 'REF-2026-12345',
  });
});

test('GT-306: saveOrderPaymentReference propagates RPC errors (not the owner, already paid)', async () => {
  const { client } = createFakeClient({ orders: [gt306OrderRow()] });
  const rpcClient = client as unknown as Record<string, unknown>;
  rpcClient.rpc = () =>
    Promise.resolve({ data: null, error: new Error('not the order owner') });
  await assert.rejects(
    () => saveOrderPaymentReference(client, 'order-1', 'REF-1'),
    /not the order owner/,
  );
});

test('GT-306: markOrderDepositPaid stamps deposit_paid_at and leaves deposit_due untouched', async () => {
  const { client, store, calls } = createFakeClient({
    orders: [gt306OrderRow(), gt306OrderRow({ id: 'order-2' })],
  });
  const updated = await markOrderDepositPaid(client, 'order-1', '2026-12-03T06:00:00.000Z');
  assert.equal(updated.deposit_paid_at, '2026-12-03T06:00:00.000Z');
  assert.equal(updated.deposit_due, 2750);
  const rows = store.get('orders') as Row[];
  assert.equal(rows.find((r) => r.id === 'order-1')?.deposit_paid_at, '2026-12-03T06:00:00.000Z');
  assert.equal(rows.find((r) => r.id === 'order-2')?.deposit_paid_at, null);
  const call = calls.find((c) => c.table === 'orders' && c.operation === 'update');
  assert.ok(call);
  assert.deepEqual(call.payload, { deposit_paid_at: '2026-12-03T06:00:00.000Z' });
});

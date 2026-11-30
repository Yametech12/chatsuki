import test from 'node:test';
import assert from 'node:assert/strict';
import type { BookingRow, ConnectionPublicRow, PriceSheetItemRow } from './data';
import {
  bookingReceiptStates,
  buildBotQuoteLine,
  buildRegisterDays,
  connectionCardState,
  connectionsToCardStates,
  countConnectedCards,
  decideSheetSource,
  formatDayHeading,
  formatRegisterTime,
  formatScheduledFor,
  parsePriceInput,
  swapSortOrders,
} from './dashboardModel';

const connectionRow = (overrides: Partial<ConnectionPublicRow> = {}): ConnectionPublicRow => ({
  id: 'conn-1',
  business_id: 'biz-1',
  type: 'telegram',
  status: 'connected',
  external_id: '@owner',
  external_label: '@owner',
  token_expires_at: null,
  metadata: {},
  connected_at: '2026-11-29T00:00:00.000Z',
  created_at: '2026-11-29T00:00:00.000Z',
  updated_at: '2026-11-29T00:00:00.000Z',
  ...overrides,
});

const bookingRow = (overrides: Partial<BookingRow> = {}): BookingRow => ({
  id: 'booking-1',
  business_id: 'biz-1',
  price_sheet_item_id: null,
  service_name: 'Barista Tasting Set (2 pax)',
  customer_name: 'Marco Santos',
  customer_mobile: '0917 555 0148',
  scheduled_for: '2026-11-30T02:00:00.000Z',
  status: 'confirmed',
  source: 'messenger',
  messenger_psid: null,
  calendar_event_id: null,
  sheet_row_ref: null,
  telegram_alert_sent_at: null,
  reminder_sent_at: null,
  notes: null,
  created_at: '2026-11-29T00:00:00.000Z',
  updated_at: '2026-11-29T00:00:00.000Z',
  ...overrides,
});

test('connectionCardState maps a stored row to its card', () => {
  const rows = [connectionRow()];
  const card = connectionCardState(rows, 'telegram');
  assert.equal(card.status, 'connected');
  assert.equal(card.isConnected, true);
  assert.equal(card.externalLabel, '@owner');
  assert.equal('access_token' in card, false);
});

test('connectionCardState reports missing when no row exists', () => {
  const card = connectionCardState([], 'facebook_page');
  assert.equal(card.status, 'missing');
  assert.equal(card.isConnected, false);
  assert.equal(card.externalLabel, null);
});

test('connectionCardState surfaces an error status without calling it connected', () => {
  const card = connectionCardState(
    [connectionRow({ type: 'google_calendar', status: 'error' })],
    'google_calendar',
  );
  assert.equal(card.status, 'error');
  assert.equal(card.isConnected, false);
});

test('connectionsToCardStates covers all three cards and counts connected', () => {
  const states = connectionsToCardStates([
    connectionRow({ type: 'facebook_page', status: 'connected' }),
    connectionRow({ type: 'google_calendar', status: 'disconnected' }),
    connectionRow({ type: 'telegram', status: 'connected' }),
  ]);
  assert.equal(countConnectedCards(states), 2);
  assert.equal(states.google_calendar.isConnected, false);
});

test('bookingReceiptStates reads the three receipt fields', () => {
  assert.deepEqual(bookingReceiptStates(bookingRow()), {
    calendar: false,
    sheet: false,
    telegram: false,
  });
  assert.deepEqual(
    bookingReceiptStates(
      bookingRow({
        calendar_event_id: 'evt-1',
        sheet_row_ref: 'Sheet!A2',
        telegram_alert_sent_at: '2026-11-29T01:00:00.000Z',
      }),
    ),
    { calendar: true, sheet: true, telegram: true },
  );
  assert.deepEqual(
    bookingReceiptStates(bookingRow({ calendar_event_id: 'evt-1' })),
    { calendar: true, sheet: false, telegram: false },
  );
});

test('formatScheduledFor renders Asia/Manila time and tolerates null', () => {
  const formatted = formatScheduledFor('2026-11-30T02:00:00.000Z');
  assert.ok(formatted);
  assert.ok(formatted.includes('Nov 30, 2026'));
  assert.ok(formatted.includes('10:00 AM'));
  assert.equal(formatScheduledFor(null), null);
  assert.equal(formatScheduledFor('not-a-date'), null);
});

test('decideSheetSource uses Supabase only when the whole chain is present', () => {
  const full = {
    configured: true,
    hasSession: true,
    hasBusiness: true,
    loadFailed: false,
    itemCount: 3,
  };
  assert.equal(decideSheetSource(full), 'supabase');
  assert.equal(decideSheetSource({ ...full, configured: false }), 'local');
  assert.equal(decideSheetSource({ ...full, hasSession: false }), 'local');
  assert.equal(decideSheetSource({ ...full, hasBusiness: false }), 'local');
  assert.equal(decideSheetSource({ ...full, loadFailed: true }), 'local');
  assert.equal(decideSheetSource({ ...full, itemCount: 0 }), 'local');
});

test('buildBotQuoteLine formats the price the way the demo does', () => {
  assert.equal(
    buildBotQuoteLine({ name: 'Barista Tasting Set (2 pax)', price: 1500 }),
    'Barista Tasting Set (2 pax) is ₱1,500.',
  );
  assert.equal(
    buildBotQuoteLine({ name: 'Haircut', price: 350, unit: 'session' }),
    'Haircut is ₱350 per session.',
  );
});

test('parsePriceInput accepts plain and grouped numbers, rejects junk', () => {
  assert.equal(parsePriceInput('1500'), 1500);
  assert.equal(parsePriceInput('1,500'), 1500);
  assert.equal(parsePriceInput(' 250.5 '), 250.5);
  assert.equal(parsePriceInput(''), null);
  assert.equal(parsePriceInput('abc'), null);
  assert.equal(parsePriceInput('-5'), null);
});

test('swapSortOrders swaps neighbours and stops at the edges', () => {
  const items: Array<Pick<PriceSheetItemRow, 'id' | 'sort_order'>> = [
    { id: 'a', sort_order: 0 },
    { id: 'b', sort_order: 1 },
    { id: 'c', sort_order: 2 },
  ];
  assert.deepEqual(swapSortOrders(items, 'b', 'up'), [
    { id: 'b', sortOrder: 0 },
    { id: 'a', sortOrder: 1 },
  ]);
  assert.deepEqual(swapSortOrders(items, 'b', 'down'), [
    { id: 'b', sortOrder: 2 },
    { id: 'c', sortOrder: 1 },
  ]);
  assert.equal(swapSortOrders(items, 'a', 'up'), null);
  assert.equal(swapSortOrders(items, 'c', 'down'), null);
  assert.equal(swapSortOrders(items, 'missing', 'up'), null);
});

test('buildRegisterDays groups by Manila day, newest first, Today flagged', () => {
  const now = new Date('2026-11-30T04:00:00.000Z'); // Nov 30, 12:00 in Manila
  const days = buildRegisterDays(
    [
      bookingRow({ id: 'b-yesterday', scheduled_for: '2026-11-29T10:00:00.000Z' }),
      bookingRow({ id: 'a-today-late', scheduled_for: '2026-11-30T02:00:00.000Z' }),
      bookingRow({ id: 'c-today-early', scheduled_for: '2026-11-29T17:30:00.000Z' }),
      bookingRow({
        id: 'd-unscheduled',
        scheduled_for: null,
        created_at: '2026-11-28T05:00:00.000Z',
      }),
    ],
    now,
  );
  assert.deepEqual(
    days.map((day) => day.key),
    ['2026-11-30', '2026-11-29', '2026-11-28'],
  );
  assert.deepEqual(
    days.map((day) => day.isToday),
    [true, false, false],
  );
  assert.deepEqual(
    days[0].bookings.map((row) => row.id),
    ['a-today-late', 'c-today-early'],
  );
  assert.deepEqual(
    days[2].bookings.map((row) => row.id),
    ['d-unscheduled'],
  );
});

test('buildRegisterDays returns an empty list for no bookings', () => {
  assert.deepEqual(buildRegisterDays([], new Date('2026-11-30T04:00:00.000Z')), []);
});

test('formatRegisterTime renders the Manila wall-clock time only', () => {
  assert.equal(formatRegisterTime('2026-11-30T02:00:00.000Z'), '10:00 AM');
  assert.equal(formatRegisterTime('2026-11-30T07:05:00.000Z'), '3:05 PM');
  assert.equal(formatRegisterTime(null), null);
  assert.equal(formatRegisterTime('not-a-date'), null);
});

test('GT-258: formatDayHeading localizes the register day heading', () => {
  // 2026-11-28 is a Saturday in Asia/Manila.
  const saturday = new Date('2026-11-28T04:00:00.000Z');
  assert.equal(formatDayHeading(saturday), 'Sat, Nov 28');
  assert.equal(formatDayHeading(saturday, 'en'), 'Sat, Nov 28');
  const tl = formatDayHeading(saturday, 'tl');
  assert.ok(tl.includes('Sab'), `TL day heading should use the Filipino weekday: ${tl}`);
  assert.ok(!tl.includes('Sat,'), `TL day heading still English: ${tl}`);
});

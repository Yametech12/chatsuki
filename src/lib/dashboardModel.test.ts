import test from 'node:test';
import assert from 'node:assert/strict';
import type { BookingRow, ConnectionPublicRow, PriceSheetItemRow } from './data';
import {
  SAMPLE_MENU_ITEMS,
  TimeoutError,
  bookingReceiptStates,
  buildBotQuoteLine,
  buildRegisterDays,
  connectionCardState,
  connectionPillState,
  connectionsToCardStates,
  countConnectedCards,
  createGenerationGuard,
  decideSheetSource,
  formatDayHeading,
  formatRegisterTime,
  formatScheduledFor,
  buildReminderText,
  manilaDayKey,
  needsAttentionBookings,
  ownerBookingNumbers,
  parsePriceInput,
  sandboxStarterQuestions,
  swapSortOrders,
  walkthroughStep,
  withTimeout,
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

test('createGenerationGuard marks only the newest token as latest', () => {
  const guard = createGenerationGuard();
  const first = guard.begin();
  assert.equal(guard.isLatest(first), true);
  const second = guard.begin();
  assert.equal(guard.isLatest(second), true);
  assert.equal(guard.isLatest(first), false);
});

test('createGenerationGuard invalidate makes an in-flight token stale', () => {
  const guard = createGenerationGuard();
  const token = guard.begin();
  assert.equal(guard.isLatest(token), true);
  guard.invalidate();
  assert.equal(guard.isLatest(token), false);
  const next = guard.begin();
  assert.equal(guard.isLatest(next), true);
});

test('withTimeout resolves a promise that settles in time', async () => {
  const value = await withTimeout(Promise.resolve(42), 1000);
  assert.equal(value, 42);
});

test('withTimeout passes through a rejection that arrives in time', async () => {
  await assert.rejects(withTimeout(Promise.reject(new Error('boom')), 1000), /boom/);
});

test('withTimeout rejects with TimeoutError when the promise hangs', async () => {
  const hanging = new Promise<string>(() => {});
  await assert.rejects(withTimeout(hanging, 20), (error: unknown) => {
    assert.ok(error instanceof TimeoutError);
    assert.equal((error as Error).name, 'TimeoutError');
    return true;
  });
});

test('Manila boundary: 2026-12-02T16:30:00Z is Dec 3 in Asia/Manila', () => {
  const instant = new Date('2026-12-02T16:30:00Z');
  assert.equal(manilaDayKey(instant), '2026-12-03');
  const formatted = formatScheduledFor('2026-12-02T16:30:00Z');
  assert.ok(formatted);
  assert.ok(formatted.includes('Dec 3, 2026'), `expected Dec 3 Manila date, got: ${formatted}`);
  assert.ok(formatted.includes('12:30 AM'), `expected 12:30 AM Manila time, got: ${formatted}`);
  const days = buildRegisterDays(
    [bookingRow({ id: 'boundary', scheduled_for: '2026-12-02T16:30:00Z' })],
    new Date('2026-12-02T00:00:00Z'),
  );
  assert.deepEqual(
    days.map((day) => day.key),
    ['2026-12-03'],
  );
  assert.equal(days[0].isToday, false);
});

test('connectionPillState maps every card status to its pill', () => {
  assert.equal(connectionPillState({ status: 'missing' }), 'not-connected');
  assert.equal(connectionPillState({ status: 'connected' }), 'live');
  assert.equal(connectionPillState({ status: 'disconnected' }), 'pending-walkthrough');
  assert.equal(connectionPillState({ status: 'error' }), 'pending-walkthrough');
  /* GT-308: a saved but unverified connection is its own pill. */
  assert.equal(connectionPillState({ status: 'pending' }), 'pending-verification');
});

test('GT-308: a pending connection never counts as connected', () => {
  const states = connectionsToCardStates([
    connectionRow({ type: 'telegram', status: 'pending' }),
  ]);
  assert.equal(states.telegram.status, 'pending');
  assert.equal(states.telegram.isConnected, false);
  assert.equal(countConnectedCards(states), 0);
  assert.equal(connectionPillState(states.telegram), 'pending-verification');
  /* A pending connection still means setup has started: step 2. */
  assert.equal(walkthroughStep({ hasPriceItems: false, cards: states }), 2);
});

test('connectionPillState agrees with connectionsToCardStates rows', () => {
  const states = connectionsToCardStates([
    connectionRow({ type: 'facebook_page', status: 'connected' }),
    connectionRow({ type: 'google_calendar', status: 'disconnected' }),
    connectionRow({ type: 'telegram', status: 'error' }),
  ]);
  assert.equal(connectionPillState(states.facebook_page), 'live');
  assert.equal(connectionPillState(states.google_calendar), 'pending-walkthrough');
  assert.equal(connectionPillState(states.telegram), 'pending-walkthrough');
  const empty = connectionsToCardStates([]);
  assert.equal(connectionPillState(empty.facebook_page), 'not-connected');
});

test('walkthroughStep derives the current step from real state', () => {
  const none = connectionsToCardStates([]);
  assert.equal(walkthroughStep({ hasPriceItems: false, cards: none }), 1);
  assert.equal(walkthroughStep({ hasPriceItems: false, cards: null }), 1);
  assert.equal(walkthroughStep({ hasPriceItems: true, cards: none }), 2);
  assert.equal(walkthroughStep({ hasPriceItems: true, cards: null }), 2);
  const pending = connectionsToCardStates([
    connectionRow({ type: 'telegram', status: 'disconnected' }),
  ]);
  assert.equal(walkthroughStep({ hasPriceItems: false, cards: pending }), 2);
  const live = connectionsToCardStates([
    connectionRow({ type: 'facebook_page', status: 'connected' }),
  ]);
  assert.equal(walkthroughStep({ hasPriceItems: false, cards: live }), 3);
  assert.equal(walkthroughStep({ hasPriceItems: true, cards: live }), 3);
});

test('sandboxStarterQuestions builds at most three questions from real item names', () => {
  assert.deepEqual(
    sandboxStarterQuestions([
      { name: 'Haircut & Wash' },
      { name: 'Manicure' },
      { name: 'Iced Spanish Latte' },
      { name: 'Hair Treatment Mask' },
    ]),
    [
      'How much is Haircut & Wash?',
      'How much is Manicure?',
      'How much is Iced Spanish Latte?',
    ],
  );
  assert.deepEqual(sandboxStarterQuestions([]), []);
  assert.deepEqual(
    sandboxStarterQuestions([
      { name: 'Hidden', is_active: false },
      { name: '  Manicure  ', is_active: true },
      { name: '   ' },
    ]),
    ['How much is Manicure?'],
  );
});

test('SAMPLE_MENU_ITEMS matches the owner sample set', () => {
  assert.deepEqual(SAMPLE_MENU_ITEMS, [
    { name: 'Haircut & Wash', price: 250, unit: 'per session', group_label: 'Services' },
    { name: 'Manicure', price: 300, unit: 'per session', group_label: 'Services' },
    { name: 'Iced Spanish Latte', price: 180, unit: 'per cup', group_label: 'Drinks' },
    { name: 'Hair Treatment Mask', price: 450, unit: 'per piece', group_label: 'Products' },
  ]);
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

test('Cycle 2: needsAttentionBookings queues pending longest waiting, then confirmed upcoming', () => {
  const now = new Date('2026-12-24T02:00:00.000Z');
  const rows = [
    bookingRow({ id: 'fresh-pending', status: 'pending', created_at: '2026-12-24T01:00:00.000Z', scheduled_for: '2026-12-25T02:00:00.000Z' }),
    bookingRow({ id: 'old-pending', status: 'pending', created_at: '2026-12-21T01:00:00.000Z', scheduled_for: null }),
    bookingRow({ id: 'later-confirmed', status: 'confirmed', scheduled_for: '2026-12-26T02:00:00.000Z' }),
    bookingRow({ id: 'soon-confirmed', status: 'confirmed', scheduled_for: '2026-12-24T04:00:00.000Z' }),
    bookingRow({ id: 'past-confirmed', status: 'confirmed', scheduled_for: '2026-12-24T01:00:00.000Z' }),
    bookingRow({ id: 'no-time-confirmed', status: 'confirmed', scheduled_for: null }),
    bookingRow({ id: 'cancelled', status: 'cancelled' }),
    bookingRow({ id: 'completed', status: 'completed' }),
    bookingRow({ id: 'no-show', status: 'no_show' }),
  ];
  const queue = needsAttentionBookings(rows, now);
  assert.deepEqual(queue.map((row) => row.id), [
    'old-pending',
    'fresh-pending',
    'soon-confirmed',
    'later-confirmed',
  ]);
  assert.equal(queue.filter((row) => row.status === 'pending').length, 2);
  assert.deepEqual(needsAttentionBookings([], now), []);
});

test('Cycle 2: ownerBookingNumbers counts bookings only from the same rows', () => {
  const now = new Date('2026-12-24T02:00:00.000Z'); // Dec 24, 10:00 Manila
  const rows = [
    bookingRow({ id: 'today-pending', status: 'pending', created_at: '2026-12-23T20:00:00.000Z' }),
    bookingRow({ id: 'edge-pending', status: 'pending', created_at: '2026-12-17T16:30:00.000Z' }),
    bookingRow({ id: 'old-confirmed', status: 'confirmed', created_at: '2026-12-10T02:00:00.000Z', scheduled_for: '2026-12-25T02:00:00.000Z' }),
    bookingRow({ id: 'past-confirmed', status: 'confirmed', created_at: '2026-12-24T01:00:00.000Z', scheduled_for: '2026-12-24T01:30:00.000Z' }),
  ];
  assert.deepEqual(ownerBookingNumbers(rows, now), {
    receivedLast7Days: 3,
    pendingWaiting: 2,
    confirmedUpcoming: 1,
  });
  assert.deepEqual(ownerBookingNumbers([], now), {
    receivedLast7Days: 0,
    pendingWaiting: 0,
    confirmedUpcoming: 0,
  });
});

test('Cycle 2: buildReminderText is confirmed-only, Manila time, no mobile number', () => {
  const row = bookingRow({ status: 'confirmed', scheduled_for: '2026-12-25T02:00:00.000Z' });
  const text = buildReminderText(row, 'Kape Kalma');
  assert.equal(
    text,
    'Hi Marco Santos, reminder lang from Kape Kalma: Barista Tasting Set (2 pax) on Dec 25, 2026, 10:00 AM.',
  );
  assert.ok(text && !text.includes('0917'));
  assert.equal(buildReminderText(bookingRow({ status: 'pending' }), 'Kape Kalma'), null);
  assert.equal(
    buildReminderText(bookingRow({ status: 'confirmed', scheduled_for: null }), 'Kape Kalma'),
    null,
  );
  assert.equal(
    buildReminderText(bookingRow({ customer_name: null }), 'Kape Kalma')?.startsWith(
      'Hi, reminder lang from Kape Kalma:',
    ),
    true,
  );
});

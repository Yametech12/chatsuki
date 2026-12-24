import type {
  BookingRow,
  ConnectionPublicRow,
  ConnectionType,
  PriceSheetItemRow,
} from './data';
import { formatPhpPrice } from '../utils/demoBot';
import type { SiteLanguage } from '../i18n/copy';

/*
  GT-234 Phase C: pure view-model derivations for the data-backed
  dashboard. Everything here is a plain function of its inputs so it can
  be unit tested with fixtures and no network. The components own the
  fetching; this module owns the shaping.
*/

/*
  GT-292 Phase A: load guards for the dashboard sections. A generation
  guard lets a section ignore a load that finished after a newer load
  started (or after the section moved to another business), and
  withTimeout turns a hung query into a rejection so the section can
  land in its error state with Retry instead of spinning forever.
*/

export class TimeoutError extends Error {
  constructor(ms: number) {
    super(`Operation timed out after ${ms} ms`);
    this.name = 'TimeoutError';
  }
}

export interface GenerationGuard {
  begin(): number;
  isLatest(token: number): boolean;
  invalidate(): void;
}

export function createGenerationGuard(): GenerationGuard {
  let current = 0;
  return {
    begin() {
      current += 1;
      return current;
    },
    isLatest(token: number) {
      return token === current;
    },
    invalidate() {
      current += 1;
    },
  };
}

export const DEFAULT_LOAD_TIMEOUT_MS = 10000;

export function withTimeout<T>(promise: Promise<T>, ms: number = DEFAULT_LOAD_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeoutError(ms)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error(String(error)));
      },
    );
  });
}

export type ConnectionCardStatus =
  | 'connected'
  | 'disconnected'
  | 'error'
  | 'pending'
  | 'missing';

export interface ConnectionCardState {
  type: ConnectionType;
  status: ConnectionCardStatus;
  isConnected: boolean;
  externalId: string | null;
  externalLabel: string | null;
}

export const CONNECTION_TYPES: ConnectionType[] = [
  'facebook_page',
  'google_calendar',
  'telegram',
];

export function connectionCardState(
  rows: ConnectionPublicRow[],
  type: ConnectionType,
): ConnectionCardState {
  const row = rows.find((candidate) => candidate.type === type);
  if (!row) {
    return {
      type,
      status: 'missing',
      isConnected: false,
      externalId: null,
      externalLabel: null,
    };
  }
  return {
    type,
    status: row.status,
    isConnected: row.status === 'connected',
    externalId: row.external_id ?? null,
    externalLabel: row.external_label ?? null,
  };
}

export function connectionsToCardStates(
  rows: ConnectionPublicRow[],
): Record<ConnectionType, ConnectionCardState> {
  return {
    facebook_page: connectionCardState(rows, 'facebook_page'),
    google_calendar: connectionCardState(rows, 'google_calendar'),
    telegram: connectionCardState(rows, 'telegram'),
  };
}

export function countConnectedCards(
  states: Record<ConnectionType, ConnectionCardState>,
): number {
  return CONNECTION_TYPES.filter((type) => states[type].isConnected).length;
}

/*
  GT-292 Phase B: connection status pill derivation. Pure mapping from
  the card state the connections view already holds:
  - no stored row ('missing') -> 'not-connected'
  - a stored row with status 'connected' -> 'live'
  - any other stored row status ('disconnected', 'error') ->
    'pending-walkthrough', because the connection was started but is
    not replying live yet and finishes in the walkthrough.
  GT-308: a stored row with status 'pending' (a saved Telegram
  handle the team has not verified yet) -> 'pending-verification'.
  It is never 'live': isConnected stays false for it, so it never
  counts toward the connected counter either.
*/
export type ConnectionPillState =
  | 'not-connected'
  | 'pending-walkthrough'
  | 'pending-verification'
  | 'live';

export function connectionPillState(
  cardState: Pick<ConnectionCardState, 'status'>,
): ConnectionPillState {
  if (cardState.status === 'connected') return 'live';
  if (cardState.status === 'missing') return 'not-connected';
  if (cardState.status === 'pending') return 'pending-verification';
  return 'pending-walkthrough';
}

/*
  GT-292 Phase B: the three step walkthrough indicator.
  Step 1: Price sheet ready. Step 2: Walkthrough with the Chatsuki
  team. Step 3: Bot live on your Page.
  Derivation, from real state only:
  - any connection pill is 'live' -> step 3
  - otherwise, the sheet has items or any connection is already
    pending walkthrough -> step 2
  - otherwise -> step 1
*/
export type WalkthroughStep = 1 | 2 | 3;

export function walkthroughStep(input: {
  hasPriceItems: boolean;
  cards: Record<ConnectionType, ConnectionCardState> | null;
}): WalkthroughStep {
  const cards = input.cards;
  if (!cards) return input.hasPriceItems ? 2 : 1;
  const pills = CONNECTION_TYPES.map((type) => connectionPillState(cards[type]));
  if (pills.some((pill) => pill === 'live')) return 3;
  if (
    input.hasPriceItems ||
    pills.some((pill) => pill === 'pending-walkthrough' || pill === 'pending-verification')
  )
    return 2;
  return 1;
}

/*
  GT-292 Phase B: starter questions for the Test Your Bot sandbox.
  Built only from real price item names, at most three, in the exact
  form a customer would ask. Inactive items are skipped when the
  caller passes the active flag, because the public desk quotes the
  published sheet.
*/
export function sandboxStarterQuestions(
  items: Array<{ name: string; is_active?: boolean }>,
): string[] {
  return items
    .filter((item) => item.is_active !== false)
    .map((item) => item.name.trim())
    .filter((name) => name.length > 0)
    .slice(0, 3)
    .map((name) => `How much is ${name}?`);
}

/*
  GT-292 Phase B: the sample menu offered by the price sheet empty
  state. Real rows the owner can edit or delete after loading, created
  through the existing createPriceItem path.
*/
export interface SampleMenuItem {
  name: string;
  price: number;
  unit: string;
  group_label: string;
}

export const SAMPLE_MENU_ITEMS: SampleMenuItem[] = [
  { name: 'Haircut & Wash', price: 250, unit: 'per session', group_label: 'Services' },
  { name: 'Manicure', price: 300, unit: 'per session', group_label: 'Services' },
  { name: 'Iced Spanish Latte', price: 180, unit: 'per cup', group_label: 'Drinks' },
  { name: 'Hair Treatment Mask', price: 450, unit: 'per piece', group_label: 'Products' },
];

export interface BookingReceiptStates {
  calendar: boolean;
  sheet: boolean;
  telegram: boolean;
}

export function bookingReceiptStates(row: BookingRow): BookingReceiptStates {
  return {
    calendar: Boolean(row.calendar_event_id),
    sheet: Boolean(row.sheet_row_ref),
    telegram: Boolean(row.telegram_alert_sent_at),
  };
}

const MANILA_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Manila',
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

export function formatScheduledFor(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return MANILA_FORMATTER.format(date);
}

const MANILA_TIME_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Manila',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

export function formatRegisterTime(iso: string | null): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return MANILA_TIME_FORMATTER.format(date);
}

const MANILA_DAY_HEADING_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Manila',
  weekday: 'short',
  month: 'short',
  day: 'numeric',
});

const MANILA_DAY_HEADING_FORMATTER_TL = new Intl.DateTimeFormat('tl-PH', {
  timeZone: 'Asia/Manila',
  weekday: 'short',
  month: 'short',
  day: 'numeric',
});

/*
  GT-258 Phase 2: the register day heading follows the site language, so
  TL mode shows Filipino weekday and month names (Sab, Nob) instead of
  the English ones. Defaults to English for existing callers.
*/
export function formatDayHeading(date: Date, language: SiteLanguage = 'en'): string {
  return (language === 'tl' ? MANILA_DAY_HEADING_FORMATTER_TL : MANILA_DAY_HEADING_FORMATTER).format(date);
}

const MANILA_DAY_PARTS_FORMATTER = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Manila',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function manilaDayKey(date: Date): string {
  const parts = MANILA_DAY_PARTS_FORMATTER.formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function bookingEffectiveInstant(row: BookingRow): number {
  const raw = row.scheduled_for ?? row.created_at;
  const time = raw ? new Date(raw).getTime() : NaN;
  return Number.isNaN(time) ? 0 : time;
}

export interface RegisterDay {
  key: string;
  isToday: boolean;
  date: Date;
  bookings: BookingRow[];
}

/*
  GT-254: the booking register is one continuous sheet, newest first,
  with a divider line whenever the Manila calendar date changes. Days
  group by the booking's scheduled instant (falling back to when the
  booking was recorded), rows inside a day run newest first, and the
  current Manila day is flagged so the view can label it Today.
*/
export function buildRegisterDays(
  bookings: BookingRow[],
  now: Date = new Date(),
): RegisterDay[] {
  const todayKey = manilaDayKey(now);
  const sorted = [...bookings].sort(
    (a, b) => bookingEffectiveInstant(b) - bookingEffectiveInstant(a),
  );
  const byKey = new Map<string, RegisterDay>();
  for (const row of sorted) {
    const instant = new Date(bookingEffectiveInstant(row));
    const key = manilaDayKey(instant);
    const group = byKey.get(key);
    if (group) {
      group.bookings.push(row);
    } else {
      byKey.set(key, { key, isToday: key === todayKey, date: instant, bookings: [row] });
    }
  }
  return [...byKey.values()].sort((a, b) => b.date.getTime() - a.date.getTime());
}

export type SheetSource = 'supabase' | 'local';

export interface SheetLoadInputs {
  configured: boolean;
  hasSession: boolean;
  hasBusiness: boolean;
  loadFailed: boolean;
  itemCount: number;
}

/*
  The single source rule: the Supabase sheet wins only when every link in
  the chain is present (configured, signed in, business exists, load
  succeeded, at least one active item). Anything else keeps the local
  sheet, so a signed out visitor or a failed load never sees an empty or
  broken demo.
*/
export function decideSheetSource(inputs: SheetLoadInputs): SheetSource {
  if (!inputs.configured) return 'local';
  if (!inputs.hasSession) return 'local';
  if (!inputs.hasBusiness) return 'local';
  if (inputs.loadFailed) return 'local';
  if (inputs.itemCount <= 0) return 'local';
  return 'supabase';
}

export function buildBotQuoteLine(item: {
  name: string;
  price: number;
  unit?: string | null;
}): string {
  const price = formatPhpPrice(item.price);
  return item.unit ? `${item.name} is ${price} per ${item.unit}.` : `${item.name} is ${price}.`;
}

export function parsePriceInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const value = Number(trimmed.replace(/,/g, ''));
  if (!Number.isFinite(value) || value < 0) return null;
  return value;
}

export interface SortOrderUpdate {
  id: string;
  sortOrder: number;
}

/*
  Moving an item up or down swaps its sort_order with its neighbour.
  Returns the two updates to persist, or null when the move is impossible
  (already at the edge, or the id is unknown). Items are expected in
  their current display order.
*/
export function swapSortOrders(
  items: Pick<PriceSheetItemRow, 'id' | 'sort_order'>[],
  id: string,
  direction: 'up' | 'down',
): SortOrderUpdate[] | null {
  const index = items.findIndex((item) => item.id === id);
  if (index < 0) return null;
  const neighbourIndex = direction === 'up' ? index - 1 : index + 1;
  if (neighbourIndex < 0 || neighbourIndex >= items.length) return null;
  const current = items[index];
  const neighbour = items[neighbourIndex];
  if (current.sort_order === neighbour.sort_order) {
    // Equal sort orders would make the swap a no-op; nudge by position.
    return [
      { id: current.id, sortOrder: neighbourIndex },
      { id: neighbour.id, sortOrder: index },
    ];
  }
  return [
    { id: current.id, sortOrder: neighbour.sort_order },
    { id: neighbour.id, sortOrder: current.sort_order },
  ];
}

/*
  Cycle 2 Phase B: Needs Attention owner queue. Bookings only, never
  operator leads or orders. Pure selector over the rows the register
  already loaded, so the queue count, the pending chip, and the strip
  waiting number all read the same array and cannot drift. Pending
  requests first, longest waiting first (created_at ascending), then
  confirmed bookings still upcoming by scheduled_for ascending. Past
  confirmed, cancelled, completed, and no_show rows never queue.
*/
export function needsAttentionBookings(
  rows: BookingRow[],
  now: Date = new Date(),
): BookingRow[] {
  const instant = (iso: string | null): number => {
    const time = iso ? new Date(iso).getTime() : NaN;
    return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
  };
  const pending = rows
    .filter((row) => row.status === 'pending')
    .sort((a, b) => instant(a.created_at) - instant(b.created_at) || a.id.localeCompare(b.id));
  const confirmedUpcoming = rows
    .filter(
      (row) =>
        row.status === 'confirmed' &&
        row.scheduled_for !== null &&
        instant(row.scheduled_for) >= now.getTime(),
    )
    .sort((a, b) => instant(a.scheduled_for) - instant(b.scheduled_for) || a.id.localeCompare(b.id));
  return [...pending, ...confirmedUpcoming];
}

/*
  Cycle 2 Phase B: owner numbers strip, bookings only. Received counts
  rows created in the last 7 Manila calendar days including today.
  Waiting is every pending row, upcoming is confirmed rows still in
  the future. Same array as the queue and chips, no other data source.
*/
export interface OwnerBookingNumbers {
  receivedLast7Days: number;
  pendingWaiting: number;
  confirmedUpcoming: number;
}

export function ownerBookingNumbers(
  rows: BookingRow[],
  now: Date = new Date(),
): OwnerBookingNumbers {
  const todayKey = manilaDayKey(now);
  const windowStartKey = manilaDayKey(new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000));
  let receivedLast7Days = 0;
  let pendingWaiting = 0;
  let confirmedUpcoming = 0;
  for (const row of rows) {
    const created = row.created_at ? new Date(row.created_at) : null;
    if (created && !Number.isNaN(created.getTime())) {
      const key = manilaDayKey(created);
      if (key >= windowStartKey && key <= todayKey) receivedLast7Days += 1;
    }
    if (row.status === 'pending') pendingWaiting += 1;
    if (row.status === 'confirmed' && row.scheduled_for) {
      const scheduled = new Date(row.scheduled_for).getTime();
      if (!Number.isNaN(scheduled) && scheduled >= now.getTime()) confirmedUpcoming += 1;
    }
  }
  return { receivedLast7Days, pendingWaiting, confirmedUpcoming };
}

/*
  Cycle 2 Phase B: reminder copy text. Confirmed bookings with a
  scheduled time only, so copied text never promises a slot that is
  only pending. The mobile number is never in the copied text, and
  copying writes nothing: no reminder_sent_at, no sent state.
*/
export function buildReminderText(
  row: BookingRow,
  businessName: string,
): string | null {
  if (row.status !== 'confirmed') return null;
  const when = formatScheduledFor(row.scheduled_for);
  if (!when) return null;
  const name = row.customer_name?.trim();
  const greeting = name ? `Hi ${name}, reminder lang` : 'Hi, reminder lang';
  return `${greeting} from ${businessName}: ${row.service_name} on ${when}.`;
}

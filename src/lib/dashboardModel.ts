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

export type ConnectionCardStatus = 'connected' | 'disconnected' | 'error' | 'missing';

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

function manilaDayKey(date: Date): string {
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

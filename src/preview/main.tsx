import { createRoot } from 'react-dom/client';
import type { SupabaseClient } from '@supabase/supabase-js';
import '../index.css';
import { EN_COPY, TL_COPY } from '../i18n/copy';
import { RealDashboard } from '../components/dashboard/RealDashboard';

/*
  GT-254 screenshot harness (dev only, never part of the production
  bundle: vite build ships index.html alone). Renders the real
  RealDashboard component against a fake Supabase client stocked with
  fixture rows, so the workbench layout can be photographed without a
  signed-in session. Query params: variant=default|full|empty,
  lang=en|tl.
*/

type Row = Record<string, unknown>;

function makeFakeClient(fixtures: Record<string, Row[]>): SupabaseClient {
  const from = (table: string) => {
    let rows = [...(fixtures[table] ?? [])];
    let singleRow: Row | null = null;
    const query: Record<string, unknown> = {
      select: () => query,
      eq: (column: string, value: unknown) => {
        rows = rows.filter((row) => row[column] === value);
        return query;
      },
      order: (column: string, options?: { ascending?: boolean }) => {
        rows = [...rows].sort((a, b) => {
          const av = String(a[column] ?? '');
          const bv = String(b[column] ?? '');
          const cmp = av < bv ? -1 : av > bv ? 1 : 0;
          return options?.ascending === false ? -cmp : cmp;
        });
        return query;
      },
      insert: (input: Row) => {
        singleRow = { id: `new-${rows.length + 1}`, ...input };
        return query;
      },
      update: () => query,
      upsert: (input: Row) => {
        singleRow = { id: 'upserted', ...input };
        return query;
      },
      single: async () => ({ data: singleRow ?? rows[0] ?? null, error: null }),
      then: (resolve: (value: { data: Row[]; error: null }) => void) =>
        resolve({ data: rows, error: null }),
    };
    return query;
  };
  return { from } as unknown as SupabaseClient;
}

const HOUR = 3_600_000;
const now = Date.now();
const iso = (msAgo: number) => new Date(now - msAgo).toISOString();

function fixtures(variant: string): Record<string, Row[]> {
  const business: Row = {
    id: 'biz-1',
    owner_id: 'user-1',
    name: 'Kape Kalma Cafe',
    category: 'Cafe',
    facebook_page_id: null,
    facebook_page_name: null,
    timezone: 'Asia/Manila',
    opening_hours: {},
    is_active: true,
    created_at: iso(30 * 24 * HOUR),
    updated_at: iso(24 * HOUR),
  };
  const connection = (
    id: string,
    type: string,
    status: string,
    label: string | null,
  ): Row => ({
    id,
    business_id: 'biz-1',
    type,
    status,
    external_id: label,
    external_label: label,
    token_expires_at: null,
    metadata: {},
    connected_at: iso(20 * 24 * HOUR),
    created_at: iso(20 * 24 * HOUR),
    updated_at: iso(20 * 24 * HOUR),
  });
  const connections: Row[] = [
    connection('conn-fb', 'facebook_page', 'connected', 'Kape Kalma Cafe'),
    connection('conn-g', 'google_calendar', 'connected', 'owner@example.com'),
  ];
  if (variant === 'full') {
    connections.push(connection('conn-tg', 'telegram', 'connected', '@kapekalma_owner'));
  }
  const item = (
    id: string,
    name: string,
    price: number,
    unit: string | null,
    sortOrder: number,
    isActive = true,
  ): Row => ({
    id,
    business_id: 'biz-1',
    name,
    description: null,
    price,
    currency: 'PHP',
    unit,
    group_label: null,
    sort_order: sortOrder,
    is_active: isActive,
    created_at: iso(20 * 24 * HOUR),
    updated_at: iso(20 * 24 * HOUR),
  });
  const priceItems: Row[] = [
    item('item-1', 'Barista Tasting Set', 1500, '2 pax', 0),
    item('item-2', 'Private Lounge Table', 1800, null, 1),
    item('item-3', 'Pastry and Pour-Over Pairing', 1400, null, 2),
    item('item-4', 'Seasonal Beans Bag', 650, '250 g', 3, false),
  ];
  const booking = (overrides: Row): Row => ({
    id: 'booking-x',
    business_id: 'biz-1',
    price_sheet_item_id: null,
    service_name: 'Barista Tasting Set',
    customer_name: null,
    customer_mobile: null,
    scheduled_for: null,
    status: 'pending',
    source: 'messenger',
    messenger_psid: null,
    calendar_event_id: null,
    sheet_row_ref: null,
    telegram_alert_sent_at: null,
    reminder_sent_at: null,
    notes: null,
    created_at: iso(48 * HOUR),
    updated_at: iso(48 * HOUR),
    ...overrides,
  });
  const bookings: Row[] =
    variant === 'empty'
      ? []
      : [
          booking({
            id: 'booking-1',
            service_name: 'Barista Tasting Set',
            customer_name: 'Marco Santos',
            customer_mobile: '0917 555 0148',
            scheduled_for: iso(2 * HOUR),
            status: 'confirmed',
            calendar_event_id: 'evt-1',
            sheet_row_ref: 'row-7',
            telegram_alert_sent_at: iso(3 * HOUR),
            created_at: iso(5 * HOUR),
          }),
          booking({
            id: 'booking-2',
            service_name: 'Private Lounge Table',
            customer_name: 'Ana Reyes',
            customer_mobile: '0918 555 0119',
            scheduled_for: new Date(now + 3 * HOUR).toISOString(),
            status: 'pending',
            created_at: iso(1 * HOUR),
          }),
          booking({
            id: 'booking-3',
            service_name: 'Pastry and Pour-Over Pairing',
            customer_name: 'Jessa Ramos',
            customer_mobile: '0920 555 0173',
            scheduled_for: iso(26 * HOUR),
            status: 'no_show',
            calendar_event_id: 'evt-3',
            sheet_row_ref: 'row-5',
            reminder_sent_at: iso(27 * HOUR),
            created_at: iso(30 * HOUR),
          }),
          booking({
            id: 'booking-4',
            service_name: 'Barista Tasting Set',
            customer_name: 'Ramon Uy',
            customer_mobile: '0917 555 0102',
            scheduled_for: iso(30 * HOUR),
            status: 'completed',
            calendar_event_id: 'evt-4',
            sheet_row_ref: 'row-4',
            telegram_alert_sent_at: iso(31 * HOUR),
            created_at: iso(34 * HOUR),
          }),
        ];
  return {
    businesses: [business],
    connections,
    price_sheet_items: priceItems,
    bookings,
  };
}

const params = new URLSearchParams(window.location.search);
const variant = params.get('variant') ?? 'default';
const copy = params.get('lang') === 'tl' ? TL_COPY : EN_COPY;
const client = makeFakeClient(fixtures(variant));

createRoot(document.getElementById('root')!).render(
  <div className="min-h-screen bg-canvas text-ink">
    <header className="border-b border-line bg-surface/92">
      <div className="mx-auto flex max-w-[1440px] items-center justify-between px-4 py-3 sm:px-6">
        <p className="flex items-center gap-2.5 font-serif text-lg font-semibold">
          <img
            src="/brand/icon-192.png"
            alt=""
            width={192}
            height={192}
            className="h-8 w-8 rounded-[10px] bg-white ring-1 ring-line object-contain"
          />
          {copy.nav.brand}
        </p>
        <p className="text-sm text-muted">owner@example.com</p>
      </div>
    </header>
    <main className="mx-auto w-full max-w-[1440px] px-4 py-8 sm:px-6 sm:py-10">
      <RealDashboard
        copy={copy.dashboard}
        language="en"
        client={client}
        userId="user-1"
        userEmail="owner@example.com"
        onBusinessName={() => {}}
        onConnectedCount={() => {}}
        onLogout={() => {}}
      />
    </main>
  </div>,
);

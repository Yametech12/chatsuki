import type { LeadData, OrderData, OrderPlan } from '../utils/siteBot';
import {
  PILOT_DEPOSIT_PHP,
  PILOT_PRICE_PHP,
  REGULAR_PRICE_PHP,
} from './businessFacts';
/*
  GT-317: the shared client is no longer imported at module load;
  deliverOrder resolves it with a dynamic import when a caller
  confirms an order without passing a client (see leadDelivery.ts).
*/

/*
  GT-291 (Part D): the widget order intake's real terminus, mirroring
  leadDelivery.ts. When a visitor who completed the lead flow confirms a
  setup order, the order is inserted into the Supabase orders table
  (database/008_orders.sql) through the shared supabase-js client, using
  the anon key and the table's insert-only RLS policy.

  The outcome is reported, never assumed: 'sent' only when the insert
  actually succeeds, 'not-sent' when Supabase is unconfigured, the insert
  returns an error, or the request itself fails. The widget completion
  copy is chosen from this outcome, so the site only claims an order was
  recorded when it truly was.

  Prices are fixed published facts: Pilot is 5,500 PHP one time with
  a 2,750 PHP deposit due, and Regular is 12,000 PHP one time with no
  deposit figure published, so deposit_due is null for Regular. Since
  GT-306 the numbers are read from src/lib/businessFacts.ts, the
  canonical facts module, instead of being restated here. The
  collection step itself (how the deposit is paid) is confirmed by
  the Chatsuki team with each customer during setup and is not
  represented here.
*/

export type OrderDeliveryOutcome = 'sent' | 'not-sent';

export interface OrderRow {
  contact_name: string | null;
  mobile: string | null;
  business_name: string | null;
  business_type: string | null;
  plan: OrderPlan;
  plan_price: number;
  deposit_due: number | null;
  status: string;
  source: string;
  /*
    GT-308: present only when the order is placed with a signed-in
    session. The key stays absent (not null) on the signed-out
    flow, so the anonymous insert keeps exactly the shape it has
    always sent and the 017 anon policy (owner_id must be NULL)
    is satisfied either way. A signed-in insert runs under the
    authenticated role, whose 017 policy requires owner_id to
    equal the caller's own user id.
  */
  owner_id?: string;
}

export const PLAN_PRICING: Record<OrderPlan, { planPrice: number; depositDue: number | null }> = {
  pilot: { planPrice: PILOT_PRICE_PHP, depositDue: PILOT_DEPOSIT_PHP },
  regular: { planPrice: REGULAR_PRICE_PHP, depositDue: null },
};

/*
  The slice of the Supabase client this module needs. The real client
  satisfies it structurally (its insert returns a thenable resolving to
  an object with an error field), and tests inject a fake with the same
  shape.
*/
export interface OrderInsertClient {
  from: (table: string) => {
    insert: (row: OrderRow) => PromiseLike<{ error: unknown }>;
  };
}

/*
  GT-302 spam hardening: buildOrderRow caps and cleans each field to
  the limits the hardened orders insert policy enforces
  (database/013_orders_spam_hardening.sql), mirroring buildLeadRow, so
  a legitimate order never bounces off the policy. Text fields are
  truncated to their caps; mobile is stripped to digits and phone
  punctuation, truncated to 32 characters, and sent as null when what
  remains is shorter than the 7 characters a dialable number needs.
  Plan, price, deposit, status, and source are already fixed values
  from PLAN_PRICING and this module, never visitor input.
*/
const CONTACT_NAME_MAX = 120;
const BUSINESS_NAME_MAX = 160;
const BUSINESS_TYPE_MAX = 120;
const MOBILE_MAX = 32;
const MOBILE_MIN = 7;

function capText(value: string | undefined, max: number): string | null {
  return value == null ? null : value.slice(0, max);
}

function cleanMobile(value: string | undefined): string | null {
  if (value == null) {
    return null;
  }
  const cleaned = value.replace(/[^0-9+() .-]/g, '').slice(0, MOBILE_MAX);
  return cleaned.length < MOBILE_MIN ? null : cleaned;
}

export function buildOrderRow(
  lead: LeadData,
  order: OrderData,
  ownerId?: string | null,
): OrderRow {
  const plan: OrderPlan = order.plan ?? 'pilot';
  const pricing = PLAN_PRICING[plan];
  const row: OrderRow = {
    contact_name: capText(lead.name, CONTACT_NAME_MAX),
    mobile: cleanMobile(lead.mobile),
    business_name: capText(order.businessName, BUSINESS_NAME_MAX),
    business_type: capText(lead.businessType, BUSINESS_TYPE_MAX),
    plan,
    plan_price: pricing.planPrice,
    deposit_due: pricing.depositDue,
    status: 'new',
    source: 'site-order-intake',
  };
  if (ownerId) {
    row.owner_id = ownerId;
  }
  return row;
}

export async function deliverOrder(
  lead: LeadData,
  order: OrderData,
  client?: OrderInsertClient | null,
  ownerId?: string | null,
): Promise<OrderDeliveryOutcome> {
  const resolved =
    client === undefined
      ? (await import('./supabaseClient')).supabaseClient
      : client;
  if (!resolved) {
    return 'not-sent';
  }
  try {
    const { error } = await resolved
      .from('orders')
      .insert(buildOrderRow(lead, order, ownerId));
    return error ? 'not-sent' : 'sent';
  } catch {
    return 'not-sent';
  }
}

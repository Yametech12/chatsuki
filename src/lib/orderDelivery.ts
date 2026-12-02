import type { LeadData, OrderData, OrderPlan } from '../utils/siteBot';
import { supabaseClient } from './supabaseClient';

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

  Prices are fixed published facts, set here and nowhere else in the
  flow: Pilot is 5,500 PHP one time with a 2,750 PHP deposit due, and
  Regular is 12,000 PHP one time with no deposit figure published, so
  deposit_due is null for Regular. The collection step itself (how the
  deposit is paid) is an owner decision and is not represented here.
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
}

export const PLAN_PRICING: Record<OrderPlan, { planPrice: number; depositDue: number | null }> = {
  pilot: { planPrice: 5500, depositDue: 2750 },
  regular: { planPrice: 12000, depositDue: null },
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

export function buildOrderRow(lead: LeadData, order: OrderData): OrderRow {
  const plan: OrderPlan = order.plan ?? 'pilot';
  const pricing = PLAN_PRICING[plan];
  return {
    contact_name: lead.name ?? null,
    mobile: lead.mobile ?? null,
    business_name: order.businessName ?? null,
    business_type: lead.businessType ?? null,
    plan,
    plan_price: pricing.planPrice,
    deposit_due: pricing.depositDue,
    status: 'new',
    source: 'site-order-intake',
  };
}

export async function deliverOrder(
  lead: LeadData,
  order: OrderData,
  client: OrderInsertClient | null = supabaseClient,
): Promise<OrderDeliveryOutcome> {
  if (!client) {
    return 'not-sent';
  }
  try {
    const { error } = await client.from('orders').insert(buildOrderRow(lead, order));
    return error ? 'not-sent' : 'sent';
  } catch {
    return 'not-sent';
  }
}

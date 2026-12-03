import type { SupabaseClient } from '@supabase/supabase-js';
import type { PriceSheetItem } from '../utils/demoBot';

export type BookingStatus = 'pending' | 'confirmed' | 'cancelled' | 'no_show' | 'completed';
export type PipelineStatus = 'new' | 'confirmed' | 'follow_up' | 'no_show' | 'closed';
export type ConnectionType = 'facebook_page' | 'google_calendar' | 'telegram';
/*
  GT-308: 'pending' is the honest state for a connection the owner
  has saved but the Chatsuki team has not verified yet (the Telegram
  handle flow). It is never counted as connected anywhere.
*/
export type ConnectionStatus = 'connected' | 'disconnected' | 'error' | 'pending';
export type SubscriptionPlan = 'pilot' | 'regular';
export type SubscriptionStatus = 'pilot_pending' | 'active' | 'past_due' | 'cancelled';

export interface ProfileRow {
  id: string;
  email: string;
  display_name: string | null;
  created_at: string;
  updated_at: string;
}

export interface BusinessRow {
  id: string;
  owner_id: string;
  name: string;
  category: string;
  facebook_page_id: string | null;
  facebook_page_name: string | null;
  timezone: string;
  opening_hours: Record<string, unknown>;
  is_active: boolean;
  /* GT-302 (database/014): when the owner confirmed the pilot in the
     dashboard; null means never confirmed. */
  pilot_confirmed_at: string | null;
  /* GT-306 (database/016): the owner's chosen web desk slug; null
     means the desk is shared by its UUID URL only. */
  slug: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateBusinessInput {
  owner_id: string;
  name: string;
  category: string;
  facebook_page_id?: string | null;
  facebook_page_name?: string | null;
  timezone?: string;
  opening_hours?: Record<string, unknown>;
  is_active?: boolean;
}

export interface PriceSheetItemRow {
  id: string;
  business_id: string;
  name: string;
  description: string | null;
  price: number;
  currency: string;
  unit: string | null;
  group_label: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreatePriceItemInput {
  business_id: string;
  name: string;
  description?: string | null;
  price: number;
  currency?: string;
  unit?: string | null;
  group_label?: string | null;
  sort_order?: number;
  is_active?: boolean;
}

export type UpdatePriceItemInput = Partial<
  Omit<PriceSheetItemRow, 'id' | 'business_id' | 'created_at' | 'updated_at'>
>;

export interface ConnectionRow {
  id: string;
  business_id: string;
  type: ConnectionType;
  status: ConnectionStatus;
  external_id: string | null;
  external_label: string | null;
  access_token: string | null;
  token_expires_at: string | null;
  metadata: Record<string, unknown>;
  connected_at: string | null;
  created_at: string;
  updated_at: string;
}

export type ConnectionPublicRow = Omit<ConnectionRow, 'access_token'>;

export interface UpsertConnectionInput {
  business_id: string;
  type: ConnectionType;
  status?: ConnectionStatus;
  external_id?: string | null;
  external_label?: string | null;
  access_token?: string | null;
  token_expires_at?: string | null;
  metadata?: Record<string, unknown>;
  connected_at?: string | null;
}

export interface BookingRow {
  id: string;
  business_id: string;
  price_sheet_item_id: string | null;
  service_name: string;
  customer_name: string | null;
  customer_mobile: string | null;
  scheduled_for: string | null;
  status: BookingStatus;
  source: string;
  messenger_psid: string | null;
  calendar_event_id: string | null;
  sheet_row_ref: string | null;
  telegram_alert_sent_at: string | null;
  reminder_sent_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeadRow {
  id: string;
  created_at: string;
  name: string | null;
  mobile: string | null;
  business_type: string | null;
  schedule: string | null;
  language: string | null;
  source: string;
  status: PipelineStatus;
}

export interface OrderRow {
  id: string;
  created_at: string;
  contact_name: string | null;
  mobile: string | null;
  business_name: string | null;
  business_type: string | null;
  plan: string;
  plan_price: number;
  deposit_due: number | null;
  status: PipelineStatus;
  source: string;
  /* GT-303 (database/015): the account that placed the order through
     /api/pilot; null for anonymous site-widget orders. */
  owner_id: string | null;
  /* GT-306 (database/016): the payment reference the customer
     recorded in the dashboard after paying the deposit, and when an
     operator verified the deposit as paid. Both null until then. */
  payment_reference: string | null;
  deposit_paid_at: string | null;
}

export const CONNECTION_PUBLIC_COLUMNS =
  'id, business_id, type, status, external_id, external_label, token_expires_at, metadata, connected_at, created_at, updated_at';

function throwIfError(error: unknown): void {
  if (error) throw error;
}

export function mapPriceSheetItemRowToDemoItem(row: PriceSheetItemRow): PriceSheetItem {
  return {
    id: row.id,
    name: row.name,
    price: Number(row.price),
  };
}

export const priceRowToDemoItem = mapPriceSheetItemRowToDemoItem;

export async function getOwnBusiness(
  client: SupabaseClient,
  ownerId: string,
): Promise<BusinessRow | null> {
  const { data, error } = await client
    .from('businesses')
    .select('*')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: true });
  throwIfError(error);
  const rows = (data ?? []) as BusinessRow[];
  return rows[0] ?? null;
}

export async function createBusiness(
  client: SupabaseClient,
  input: CreateBusinessInput,
): Promise<BusinessRow> {
  const { data, error } = await client.from('businesses').insert(input).select('*').single();
  throwIfError(error);
  return data as BusinessRow;
}

/*
  GT-302: record the pilot confirmation on the business row itself
  (database/014_business_pilot_confirmation.sql). The write rides the
  owner-scoped businesses update policy from 012. Returns the updated
  row so the caller can keep its copy of the business in sync.
*/
export async function updateBusinessPilotConfirmed(
  client: SupabaseClient,
  businessId: string,
  confirmedAt: string,
): Promise<BusinessRow> {
  const { data, error } = await client
    .from('businesses')
    .update({ pilot_confirmed_at: confirmedAt })
    .eq('id', businessId)
    .select('*')
    .single();
  throwIfError(error);
  return data as BusinessRow;
}

export async function listPriceItems(
  client: SupabaseClient,
  businessId: string,
  options: { activeOnly?: boolean } = {},
): Promise<PriceSheetItemRow[]> {
  let query = client
    .from('price_sheet_items')
    .select('*')
    .eq('business_id', businessId);
  if (options.activeOnly) {
    query = query.eq('is_active', true);
  }
  const { data, error } = await query.order('sort_order', { ascending: true });
  throwIfError(error);
  return (data ?? []) as PriceSheetItemRow[];
}

export async function listActivePriceItems(
  client: SupabaseClient,
  businessId: string,
): Promise<PriceSheetItemRow[]> {
  return listPriceItems(client, businessId, { activeOnly: true });
}

export async function listAllPriceItems(
  client: SupabaseClient,
  businessId: string,
): Promise<PriceSheetItemRow[]> {
  return listPriceItems(client, businessId, { activeOnly: false });
}

export async function createPriceItem(
  client: SupabaseClient,
  input: CreatePriceItemInput,
): Promise<PriceSheetItemRow> {
  const { data, error } = await client
    .from('price_sheet_items')
    .insert(input)
    .select('*')
    .single();
  throwIfError(error);
  return data as PriceSheetItemRow;
}

export async function updatePriceItem(
  client: SupabaseClient,
  businessId: string,
  id: string,
  updates: UpdatePriceItemInput,
): Promise<PriceSheetItemRow> {
  const { data, error } = await client
    .from('price_sheet_items')
    .update(updates)
    .eq('id', id)
    .eq('business_id', businessId)
    .select('*')
    .single();
  throwIfError(error);
  return data as PriceSheetItemRow;
}

export async function setPriceItemActive(
  client: SupabaseClient,
  businessId: string,
  id: string,
  isActive: boolean,
): Promise<PriceSheetItemRow> {
  return updatePriceItem(client, businessId, id, { is_active: isActive });
}

export async function updatePriceItemSortOrder(
  client: SupabaseClient,
  businessId: string,
  id: string,
  sortOrder: number,
): Promise<PriceSheetItemRow> {
  return updatePriceItem(client, businessId, id, { sort_order: sortOrder });
}

export async function listConnections(
  client: SupabaseClient,
  businessId: string,
): Promise<ConnectionPublicRow[]> {
  const { data, error } = await client
    .from('connections')
    .select(CONNECTION_PUBLIC_COLUMNS)
    .eq('business_id', businessId);
  throwIfError(error);
  return (data ?? []) as ConnectionPublicRow[];
}

export async function upsertConnection(
  client: SupabaseClient,
  input: UpsertConnectionInput,
): Promise<ConnectionPublicRow> {
  const { data, error } = await client
    .from('connections')
    .upsert(input, { onConflict: 'business_id,type' })
    .select(CONNECTION_PUBLIC_COLUMNS)
    .single();
  throwIfError(error);
  return data as ConnectionPublicRow;
}

/*
  GT-303: disconnect prefers the Vault-purging RPC
  (owner_disconnect_connection, database/015), which clears the
  stored token server-side. When the RPC is unavailable (older
  deployments, or a client without an rpc method) or returns an
  error, the direct update below runs unchanged as the fallback.
*/
export async function disconnectConnection(
  client: SupabaseClient,
  businessId: string,
  type: ConnectionType,
): Promise<ConnectionPublicRow> {
  let rpcOk = false;
  try {
    const rpcFn = (client as { rpc?: unknown }).rpc;
    if (typeof rpcFn === 'function') {
      const { error } = await (
        rpcFn as (
          fn: string,
          args: Record<string, unknown>,
        ) => Promise<{ error: unknown }>
      ).call(client, 'owner_disconnect_connection', {
        p_business_id: businessId,
        p_type: type,
      });
      rpcOk = !error;
    }
  } catch {
    rpcOk = false;
  }
  if (rpcOk) {
    const { data, error } = await client
      .from('connections')
      .select(CONNECTION_PUBLIC_COLUMNS)
      .eq('business_id', businessId)
      .eq('type', type)
      .single();
    throwIfError(error);
    return data as ConnectionPublicRow;
  }
  /*
    GT-308: the fallback also nulls access_token_ref, so the row
    never keeps a live Vault reference after a disconnect. The
    orphaned Vault secret itself can only be deleted by the RPC
    above (or by hand); on a pre-015 database it stays orphaned in
    Vault with no row pointing at it, which is inert.
  */
  const { data, error } = await client
    .from('connections')
    .update({
      status: 'disconnected',
      access_token: null,
      access_token_ref: null,
      token_expires_at: null,
    })
    .eq('business_id', businessId)
    .eq('type', type)
    .select(CONNECTION_PUBLIC_COLUMNS)
    .single();
  throwIfError(error);
  return data as ConnectionPublicRow;
}

export interface SubscriptionRow {
  id: string;
  business_id: string;
  plan: SubscriptionPlan;
  status: SubscriptionStatus;
  setup_fee_php: number | null;
  pilot_confirmed_at: string | null;
  created_at: string;
  updated_at: string;
}

/*
  GT-303: read the subscription row for a business (database/000 and
  013). Best-effort by contract: any error or missing row returns
  null and this never throws, so callers can fall back to the
  business row's own pilot_confirmed_at.
*/
export async function getSubscription(
  client: SupabaseClient,
  businessId: string,
): Promise<SubscriptionRow | null> {
  try {
    const { data, error } = await client
      .from('subscriptions')
      .select(
        'id, business_id, plan, status, setup_fee_php, pilot_confirmed_at, created_at, updated_at',
      )
      .eq('business_id', businessId)
      .maybeSingle();
    if (error || !data) return null;
    return data as SubscriptionRow;
  } catch {
    return null;
  }
}

/*
  GT-303: operator gate for operator-only dashboard sections. True
  only when the profile row exists and is_operator is exactly true;
  every other outcome (error, missing row, non-true value) is false
  and this never throws.
*/
export async function resolveOperatorAccess(
  client: SupabaseClient,
  userId: string,
): Promise<boolean> {
  try {
    const { data, error } = await client
      .from('profiles')
      .select('is_operator')
      .eq('id', userId)
      .maybeSingle();
    if (error || !data) return false;
    return (data as { is_operator?: unknown }).is_operator === true;
  } catch {
    return false;
  }
}

export async function listBookings(
  client: SupabaseClient,
  businessId: string,
  status?: BookingStatus,
): Promise<BookingRow[]> {
  let query = client.from('bookings').select('*').eq('business_id', businessId);
  if (status) {
    query = query.eq('status', status);
  }
  const { data, error } = await query.order('scheduled_for', { ascending: true });
  throwIfError(error);
  return (data ?? []) as BookingRow[];
}

export async function updateBookingStatus(
  client: SupabaseClient,
  id: string,
  status: BookingStatus,
): Promise<BookingRow> {
  const { data, error } = await client
    .from('bookings')
    .update({ status })
    .eq('id', id)
    .select('*')
    .single();
  throwIfError(error);
  return data as BookingRow;
}

export async function listLeads(client: SupabaseClient): Promise<LeadRow[]> {
  const { data, error } = await client
    .from('leads')
    .select('*')
    .order('created_at', { ascending: false });
  throwIfError(error);
  return (data ?? []) as LeadRow[];
}

export async function updateLeadStatus(
  client: SupabaseClient,
  id: string,
  status: PipelineStatus,
): Promise<LeadRow> {
  const { data, error } = await client
    .from('leads')
    .update({ status })
    .eq('id', id)
    .select('*')
    .single();
  throwIfError(error);
  return data as LeadRow;
}

export async function listOrders(client: SupabaseClient): Promise<OrderRow[]> {
  const { data, error } = await client
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false });
  throwIfError(error);
  return (data ?? []) as OrderRow[];
}

export async function updateOrderStatus(
  client: SupabaseClient,
  id: string,
  status: PipelineStatus,
): Promise<OrderRow> {
  const { data, error } = await client
    .from('orders')
    .update({ status })
    .eq('id', id)
    .select('*')
    .single();
  throwIfError(error);
  return data as OrderRow;
}

/*
  GT-306: set or clear the business's desk slug (database/016). The
  write rides the owner-scoped businesses update policy (000/012).
  A slug another business already uses fails with the Postgres
  unique-violation code 23505, which the dashboard maps to its
  slug-taken message; the raw error propagates for that check.
*/
export async function updateBusinessSlug(
  client: SupabaseClient,
  businessId: string,
  slug: string | null,
): Promise<BusinessRow> {
  const { data, error } = await client
    .from('businesses')
    .update({ slug })
    .eq('id', businessId)
    .select('*')
    .single();
  throwIfError(error);
  return data as BusinessRow;
}

/*
  GT-306: the signed-in owner's own orders (placed through
  /api/pilot, which stamps owner_id). RLS also scopes the read
  (015: owners may view their own orders); the explicit filter keeps
  the intent obvious and the result identical for operator accounts,
  whose pipeline view is listOrders instead.
*/
export async function listOwnOrders(
  client: SupabaseClient,
  ownerId: string,
): Promise<OrderRow[]> {
  const { data, error } = await client
    .from('orders')
    .select('*')
    .eq('owner_id', ownerId)
    .order('created_at', { ascending: false });
  throwIfError(error);
  return (data ?? []) as OrderRow[];
}

/*
  GT-306: record the deposit payment reference on the owner's own
  order. The write goes through the owner_set_order_payment_reference
  RPC (database/016), which checks ownership server-side and writes
  that one column only; there is no owner UPDATE policy on orders to
  ride instead, by design. Errors (not the owner, no deposit due,
  already paid, bad reference) propagate to the caller.
*/
export async function saveOrderPaymentReference(
  client: SupabaseClient,
  orderId: string,
  reference: string,
): Promise<void> {
  const { error } = await client.rpc('owner_set_order_payment_reference', {
    p_order_id: orderId,
    p_reference: reference,
  });
  throwIfError(error);
}

/*
  GT-306: the operator's deposit verification. Stamps deposit_paid_at
  on the order; rides the operator update policy from 015, the same
  policy updateOrderStatus uses.
*/
export async function markOrderDepositPaid(
  client: SupabaseClient,
  id: string,
  paidAt: string,
): Promise<OrderRow> {
  const { data, error } = await client
    .from('orders')
    .update({ deposit_paid_at: paidAt })
    .eq('id', id)
    .select('*')
    .single();
  throwIfError(error);
  return data as OrderRow;
}

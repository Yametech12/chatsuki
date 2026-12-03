-- ===========================================================================
-- CHATSUKI - 017: orders insert column lockdown (GT-308, GT-307 Blocker 1)
-- Run once in the Supabase SQL Editor, AFTER 013_orders_spam_hardening.sql,
-- 015_pipeline_operator_lockdown.sql, and 016_desk_slug_and_payment.sql.
--
-- Why this exists: 013 hardened the anonymous orders insert, but its
-- WITH CHECK names only the columns that existed at the time. Postgres
-- does not restrict columns a WITH CHECK never mentions, and two later
-- migrations added sensitive ones: owner_id (015) and payment_reference
-- and deposit_paid_at (016). Until this file runs, an anonymous caller
-- holding the public anon key can insert an order that already looks
-- deposit-paid (deposit_paid_at set, payment_reference filled) and is
-- attributed to any owner (owner_id set to someone else's user id),
-- which is exactly what the operator pipeline renders as a verified
-- deposit record.
--
-- What changes:
-- - The anon insert policy (same name as 008 and 013) keeps every 013
--   validation and additionally requires owner_id, payment_reference,
--   and deposit_paid_at to be NULL: the public widget intake never
--   sets any of the three, so a legitimate anonymous order is
--   unaffected.
-- - A new authenticated insert policy lets a signed-in owner submit
--   an order through the widget as themselves: owner_id must equal
--   auth.uid(), the same plan, price, deposit, status, and source
--   validation as the anon path applies, and payment_reference and
--   deposit_paid_at must still be NULL at insert time (the reference
--   is recorded afterwards through the owner-scoped update path from
--   016, and deposit_paid_at is set by the operator mark-paid action).
-- - The matching table grant: 008 granted INSERT only to anon and
--   service_role, so the authenticated policy needs its grant written
--   out here (policies without grants fail every REST call with
--   42501).
--
-- Nothing else changes: /api/pilot writes with the service role and
-- bypasses RLS as before, operator reads and updates stay as 015 set
-- them, and owner reads of their own orders stay as 015 set them.
-- ===========================================================================

-- anon: insert only, 013 validation plus the three later columns
-- locked to NULL. The policy keeps the 008 name so dashboards and
-- notes that refer to it stay accurate.
drop policy if exists "orders: anyone may submit an order" on public.orders;
create policy "orders: anyone may submit an order"
  on public.orders for insert
  to anon
  with check (
    (contact_name is null or char_length(contact_name) <= 120)
    and (
      mobile is null
      or (
        char_length(mobile) <= 32
        and mobile ~ '^[0-9+() .-]{7,32}$'
      )
    )
    and (business_name is null or char_length(business_name) <= 160)
    and (business_type is null or char_length(business_type) <= 120)
    and plan in ('pilot', 'regular')
    and (
      (plan = 'pilot' and plan_price = 5500 and deposit_due = 2750)
      or (plan = 'regular' and plan_price = 12000 and deposit_due is null)
    )
    and status = 'new'
    and source = 'site-order-intake'
    and owner_id is null
    and payment_reference is null
    and deposit_paid_at is null
  );

-- authenticated: a signed-in owner may submit an order only as
-- themselves, with the same payload validation as the anon path and
-- the payment fields still locked to NULL at insert time.
drop policy if exists "orders: signed-in owners may submit their own order" on public.orders;
create policy "orders: signed-in owners may submit their own order"
  on public.orders for insert
  to authenticated
  with check (
    owner_id = auth.uid()
    and (contact_name is null or char_length(contact_name) <= 120)
    and (
      mobile is null
      or (
        char_length(mobile) <= 32
        and mobile ~ '^[0-9+() .-]{7,32}$'
      )
    )
    and (business_name is null or char_length(business_name) <= 160)
    and (business_type is null or char_length(business_type) <= 120)
    and plan in ('pilot', 'regular')
    and (
      (plan = 'pilot' and plan_price = 5500 and deposit_due = 2750)
      or (plan = 'regular' and plan_price = 12000 and deposit_due is null)
    )
    and status = 'new'
    and source = 'site-order-intake'
    and payment_reference is null
    and deposit_paid_at is null
  );

-- Table-level grant for the authenticated policy above (008 granted
-- INSERT to anon and service_role only).
grant insert on public.orders to authenticated;

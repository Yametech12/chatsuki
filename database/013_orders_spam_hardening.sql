-- ===========================================================================
-- CHATSUKI - 013: orders spam-insert hardening (GT-302)
-- Run once in the Supabase SQL Editor, AFTER 008_orders.sql.
--
-- Why this exists: 008_orders.sql opened the orders table to anonymous
-- inserts with a with check (true) policy, so any payload that reached
-- the REST endpoint landed as an order row: an arbitrary plan, an
-- arbitrary plan_price (0, a negative figure, anything), an arbitrary
-- status, and unbounded text fields. The leads table got its hardening
-- in 010_leads_spam_hardening.sql; this file is the same treatment for
-- orders, in the same style: keep the same policy name, the same
-- insert-only access, and the same grants, but validate the payload
-- inside the policy itself.
--
-- What changes: an anon insert is now accepted only when the row is
-- exactly the shape the real order intake can produce:
-- - contact_name at most 120 characters
-- - mobile at most 32 characters, 7 to 32 characters long, digits and
--   phone punctuation only (plus, parentheses, space, dot, hyphen)
-- - business_name at most 160 characters
-- - business_type at most 120 characters
-- - plan exactly 'pilot' or 'regular'
-- - plan_price and deposit_due matching the published figures for the
--   plan: pilot is 5500 with a 2750 deposit due; regular is 12000 with
--   no deposit figure (deposit_due must be NULL)
-- - status exactly 'new' (an insert can never arrive pre-confirmed or
--   pre-closed; the pipeline moves it from there)
-- - source exactly 'site-order-intake'
-- Oversized, malformed, or price-tampered payloads are rejected by RLS
-- instead of landing as rows. No column constraint changes and no grant
-- changes: the table shape and who may do what stay exactly as 008 set
-- them.
--
-- Why legitimate orders are unaffected: the widget sets plan, price,
-- deposit, status, and source itself from fixed values, and caps and
-- cleans the visitor's text fields first, in the companion change to
-- src/lib/orderDelivery.ts (buildOrderRow truncates the text fields to
-- these same caps and strips mobile down to the allowed characters
-- before insert), so a real order never bounces off this policy.
-- Well-formed junk that mimics a real order can still pass; this
-- change removes the oversized, malformed, and price-tampered bulk,
-- it is not a captcha or a rate limit.
-- ===========================================================================

-- anon: insert only, now with a validating check. The policy keeps the
-- 008 name so dashboards and notes that refer to it stay accurate.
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
  );

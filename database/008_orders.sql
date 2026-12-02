-- ===========================================================================
-- CHATSUKI - 008: orders table (GT-291, Part D deposit order intake)
-- Run once in the Supabase SQL Editor, AFTER schema.sql and 002_grants.sql.
--
-- Why this exists: after the in-site widget lead flow completes and the
-- lead is delivered, the visitor may place a setup order (Pilot or
-- Regular). This table is the order's record: one row per confirmed
-- order, inserted as the anon role through the table's insert-only RLS
-- policy, with the contact fields reused from the lead the visitor just
-- completed (name, mobile, business type) plus the business name and
-- the plan they picked.
--
-- The collection step (payment) is intentionally NOT represented in
-- this table or anywhere in the intake flow: how the deposit is
-- collected (for example a manual transfer or a payment gateway) is an
-- owner decision that has not been made yet. No payment method, account
-- number, gateway, or payment link is named in the flow, and no column
-- here pretends a payment happened. When the owner picks the mechanism,
-- it slots in after the order record without reworking this table.
--
-- deposit_due is 2750 for the pilot plan (the published ₱2,750 deposit
-- to start, with the remaining ₱2,750 due at the live walkthrough) and
-- NULL for regular, because no regular deposit figure is published.
-- plan_price is the full one-time price: 5500 for pilot, 12000 for
-- regular. There is no monthly fee.
--
-- Access rules, deliberately minimal, mirroring 003_leads.sql:
-- - anon may INSERT only. There is no anon select, update, or delete
--   policy, so an order can be submitted but never read back, edited,
--   or removed through the public API.
-- - Spam hardening for orders (field validation, payload limits, rate
--   limiting) is a separate future step, the same deliberate trade-off
--   003 made for leads; this policy mirrors 003 as ordered.
-- - service_role keeps full access, so owner-side reads and alerts run
--   server-side, never from the browser.
-- - The GRANTs are written out in this file on purpose: the GT-234
--   lesson is that RLS policies without table-level grants fail every
--   REST call with 42501.
-- ===========================================================================

create extension if not exists pgcrypto;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  contact_name text,
  mobile text,
  business_name text,
  business_type text,
  plan text not null,
  plan_price integer not null,
  deposit_due integer,
  status text not null default 'new',
  source text not null default 'site-order-intake'
);

alter table public.orders enable row level security;

-- anon: insert only. No other policy is created for any role here, so
-- select, update, and delete stay closed to anon and authenticated.
drop policy if exists "orders: anyone may submit an order" on public.orders;
create policy "orders: anyone may submit an order"
  on public.orders for insert
  to anon
  with check (true);

-- Table-level grants (see the header: policies alone are not enough).
grant insert on public.orders to anon;
grant select, insert, update, delete on public.orders to service_role;

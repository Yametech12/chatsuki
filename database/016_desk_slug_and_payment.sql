-- ===========================================================================
-- CHATSUKI - 016: web desk slug and deposit payment reference (GT-306)
-- Run once in the Supabase SQL Editor, AFTER 015. This file is the
-- last step of the numbered sequence before partd_alert_feeds.sql.
--
-- Why this exists, two product gaps:
--
-- 1. The web desk URL was the raw business UUID
--    (https://chatsuki.vercel.app/desk/<uuid>), which no owner can
--    read aloud, print on a QR code, or put in a Facebook Page bio.
--    businesses gains a slug: a short, unique, human-readable name
--    the owner picks in the dashboard. The desk resolves a slug OR
--    the UUID; the UUID URL keeps working forever, so every link
--    already shared stays valid.
--
-- 2. A pilot order recorded the deposit DUE (008/013) but had
--    nowhere to record that a deposit was actually PAID, or the
--    payment reference the customer received from their transfer.
--    orders gains payment_reference (the reference number the
--    customer enters in their dashboard after paying) and
--    deposit_paid_at (set by an operator when the payment is
--    verified). No payment channel, account number, or account name
--    is stored or named anywhere: the receiving account is confirmed
--    by the Chatsuki team with each customer during setup.
--
-- Access rules:
-- - Slug: no policy changes. The desk resolves slugs server-side
--   with the service role (api/desk.ts), and the owner edits their
--   own slug under the existing owner-scoped businesses update
--   policy (000/012) and its update grant. Anon gains nothing.
-- - payment_reference: visitors never write it. The anon insert
--   policies (008/013) are untouched, and the widget insert never
--   sends these columns. The business owner writes their own
--   order's reference only through the owner_set_order_payment_reference
--   RPC below, which checks ownership itself; there is deliberately
--   no owner UPDATE policy on orders, so an owner cannot rewrite
--   plan, price, or status on their own order through the REST API.
-- - deposit_paid_at: operators set it from the pipeline under the
--   operator update policy from 015. Owners read their own order's
--   paid state under the owner select policy from 015.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Guard: fail loudly, before changing anything, if the tables this
-- file assumes are not present. Same fail-loud do-block style as
-- database/014 and database/015.
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.businesses') is null
     or to_regclass('public.orders') is null then
    raise exception 'GT-306 016: public.businesses or public.orders is missing. Apply 000 and the earlier migrations first, then re-run 016.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Desk slug: nullable, so every existing business keeps working by
-- UUID until its owner picks a slug. The CHECK keeps the shape the
-- dashboard validates client-side (src/lib/deskSlug.ts): lowercase
-- letters, digits, and hyphens, 3 to 40 characters, starting and
-- ending with a letter or digit. The unique index ignores NULLs
-- (Postgres unique indexes treat NULLs as distinct), so slugless
-- businesses never collide with each other.
-- ---------------------------------------------------------------------------

alter table public.businesses
  add column if not exists slug text;

alter table public.businesses
  drop constraint if exists businesses_slug_shape;
alter table public.businesses
  add constraint businesses_slug_shape
  check (
    slug is null
    or (
      char_length(slug) between 3 and 40
      and slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$'
    )
  );

create unique index if not exists businesses_slug_unique
  on public.businesses (slug);

-- ---------------------------------------------------------------------------
-- Deposit payment record on orders. Both columns nullable: an order
-- starts with neither, the customer fills the reference after
-- paying, and an operator stamps deposit_paid_at on verification.
-- deposit_due (008) is NOT touched; it still says what is owed.
-- ---------------------------------------------------------------------------

alter table public.orders
  add column if not exists payment_reference text;

alter table public.orders
  add column if not exists deposit_paid_at timestamptz;

-- ---------------------------------------------------------------------------
-- Owner payment-reference RPC: the one write path an owner has on
-- their own order. Security definer with an explicit ownership
-- check, mirroring owner_disconnect_connection in 015. It writes
-- payment_reference and nothing else, only while the deposit is
-- still unpaid (once an operator has verified payment, the record
-- is locked), and only on orders that actually carry a deposit due.
-- The reference is trimmed and capped at 120 characters, the same
-- cap style the insert policies use for visitor text.
-- ---------------------------------------------------------------------------

create or replace function public.owner_set_order_payment_reference(
  p_order_id uuid,
  p_reference text
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_owner uuid;
  v_deposit_due integer;
  v_paid_at timestamptz;
  v_reference text;
begin
  v_reference := nullif(btrim(coalesce(p_reference, '')), '');
  if v_reference is null or char_length(v_reference) > 120 then
    raise exception 'a payment reference of 1 to 120 characters is required';
  end if;

  select owner_id, deposit_due, deposit_paid_at
    into v_owner, v_deposit_due, v_paid_at
    from public.orders
   where id = p_order_id;

  if v_owner is null or v_owner <> auth.uid() then
    raise exception 'not the order owner';
  end if;
  if v_deposit_due is null then
    raise exception 'this order has no deposit due';
  end if;
  if v_paid_at is not null then
    raise exception 'deposit already recorded as paid';
  end if;

  update public.orders
     set payment_reference = v_reference
   where id = p_order_id;
end;
$$;

comment on function public.owner_set_order_payment_reference(uuid, text) is
  'GT-306: the business owner records the payment reference for the deposit on their own order (from /api/pilot). Ownership is checked against auth.uid() inside; the write touches payment_reference only, and only while deposit_paid_at is still null. Operators verify payment by setting deposit_paid_at under the 015 operator update policy.';

revoke execute on function public.owner_set_order_payment_reference(uuid, text) from public, anon;
grant execute on function public.owner_set_order_payment_reference(uuid, text) to authenticated;

-- ===========================================================================
-- Verification after applying (run as checks, expect the noted results):
--   a) Columns and constraint present:
--        select column_name from information_schema.columns
--         where table_schema = 'public'
--           and ((table_name = 'businesses' and column_name = 'slug')
--             or (table_name = 'orders' and column_name in
--                 ('payment_reference', 'deposit_paid_at')));
--      Expect 3 rows. And the unique index:
--        select indexname from pg_indexes
--         where schemaname = 'public' and indexname = 'businesses_slug_unique';
--   b) As the owner JWT: updating your own business row with
--      slug = 'kape-kalma' succeeds; a second business (any owner)
--      taking the same slug fails on businesses_slug_unique; a slug
--      of 'Bad Slug' fails on businesses_slug_shape.
--   c) As the owner JWT: POST /rest/v1/rpc/owner_set_order_payment_reference
--      for your own unpaid pilot order sets payment_reference; the
--      same call for another owner's order raises 'not the order
--      owner'; for a regular order raises 'this order has no deposit
--      due'. As anon, the RPC call must fail.
--   d) As an operator JWT: PATCH on your pipeline order setting
--      deposit_paid_at works under the 015 operator update policy.
--      As a non-operator owner JWT, a direct PATCH on orders still
--      fails (no owner update policy exists by design).
-- ===========================================================================

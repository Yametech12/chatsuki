-- ===========================================================================
-- CHATSUKI - 009: lead and order pipeline, dashboard status access (GT-291)
-- Run once in the Supabase SQL Editor, AFTER 007_bookings.sql and
-- 008_orders.sql. (003_leads.sql must also have run; it creates leads.)
--
-- Why this exists: the dashboard gains a sales pipeline. Site leads
-- (public.leads) and setup orders (public.orders) each get a status
-- column value set of 'new', 'confirmed', 'follow_up', 'no_show',
-- 'closed', and signed-in dashboard users can read both tables and
-- move rows between those statuses. Bookings keep their existing
-- register status set; this file only adds owner-scoped read and
-- status-update access for the dashboard register, it does not change
-- the bookings status set or any existing bookings policy.
--
-- Honest access note for leads and orders: site leads and orders are
-- the operator's sales pipeline. The policies below open them to the
-- 'authenticated' role, which currently means any signed-in Chatsuki
-- account. That matches the current single-operator stage of the
-- product, where the only signed-in accounts are the operator's own.
-- Owner-scoping leads and orders is future work, to be done when more
-- operator accounts exist; until then, do not treat these two tables
-- as per-account private.
--
-- Bookings are different: they belong to a business, and businesses
-- carry an owner_id, so the bookings policies below are scoped to
-- businesses the signed-in user owns.
--
-- The GRANTs are written out in this file on purpose: the GT-234
-- lesson is that RLS policies without table-level grants fail every
-- REST call with 42501.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- leads: status column, status check, pipeline policies
-- ---------------------------------------------------------------------------

alter table public.leads
  add column if not exists status text not null default 'new';

-- Re-runnable check constraint: drop any prior version, then add.
do $$
begin
  alter table public.leads drop constraint if exists leads_status_check;
  alter table public.leads
    add constraint leads_status_check
    check (status in ('new', 'confirmed', 'follow_up', 'no_show', 'closed'));
end $$;

drop policy if exists "leads: signed-in users may view the pipeline (GT-291)" on public.leads;
create policy "leads: signed-in users may view the pipeline (GT-291)"
  on public.leads for select
  to authenticated
  using (true);

drop policy if exists "leads: signed-in users may update status (GT-291)" on public.leads;
create policy "leads: signed-in users may update status (GT-291)"
  on public.leads for update
  to authenticated
  using (true)
  with check (true);

grant select, update on public.leads to authenticated;

-- ---------------------------------------------------------------------------
-- orders: status check (the status column already exists from 008),
-- pipeline policies
-- ---------------------------------------------------------------------------

do $$
begin
  alter table public.orders drop constraint if exists orders_status_check;
  alter table public.orders
    add constraint orders_status_check
    check (status in ('new', 'confirmed', 'follow_up', 'no_show', 'closed'));
end $$;

drop policy if exists "orders: signed-in users may view the pipeline (GT-291)" on public.orders;
create policy "orders: signed-in users may view the pipeline (GT-291)"
  on public.orders for select
  to authenticated
  using (true);

drop policy if exists "orders: signed-in users may update status (GT-291)" on public.orders;
create policy "orders: signed-in users may update status (GT-291)"
  on public.orders for update
  to authenticated
  using (true)
  with check (true);

grant select, update on public.orders to authenticated;

-- ---------------------------------------------------------------------------
-- bookings: owner-scoped read and status update for the dashboard
-- register. The bookings status set and all existing policies are
-- left exactly as they are.
-- ---------------------------------------------------------------------------

drop policy if exists "bookings: owner may view own business bookings (GT-291)" on public.bookings;
create policy "bookings: owner may view own business bookings (GT-291)"
  on public.bookings for select
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = bookings.business_id and b.owner_id = auth.uid()
    )
  );

drop policy if exists "bookings: owner may update own business bookings (GT-291)" on public.bookings;
create policy "bookings: owner may update own business bookings (GT-291)"
  on public.bookings for update
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = bookings.business_id and b.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = bookings.business_id and b.owner_id = auth.uid()
    )
  );

grant select, update on public.bookings to authenticated;

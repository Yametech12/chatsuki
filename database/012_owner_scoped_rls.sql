-- ===========================================================================
-- CHATSUKI - 012: owner-scoped RLS for businesses, price_sheet_items,
-- connections, and bookings (GT-292, Phase A)
-- Run once in the Supabase SQL Editor, AFTER 011_rate_limits.sql. The
-- full activation sequence is 007, 008, 009, 010, 011, then this file,
-- in that order. Owner-facing behaviors in this file activate only once
-- the owner applies that full sequence in the Supabase SQL Editor;
-- until then nothing in the live database changes.
--
-- Purpose: close the owner-scoping gap for the owner-facing tables.
-- Migrations 007 to 011 cover bookings (009, owner-scoped), leads,
-- orders, and rate_limits. No migration in this repo defines any policy
-- for public.businesses, public.price_sheet_items, or
-- public.connections: those tables and whatever policies they carry
-- live only in schema.sql and 002_grants.sql, which are absent from
-- this repo. GT-290 verified by anon-key probes that all three tables
-- deny anon today, but per-owner row scoping for signed-in users has
-- never been verified from the repo. This file states that scoping
-- explicitly, in the same style as 009, so the guarantee lives in the
-- repo instead of only in the live database.
--
-- Access model this file encodes (from src/lib/data.ts):
-- - businesses: a signed-in user reads, creates, and updates only rows
--   where owner_id = auth.uid(). getOwnBusiness selects by owner_id and
--   createBusiness inserts with owner_id set to the signed-in user.
--   The app never deletes a business, so no delete policy is created.
-- - price_sheet_items: rows belong to a business (business_id). A
--   signed-in user may select, insert, and update items only for a
--   business they own. The app never deletes a price item from the
--   browser (deactivation is an update of is_active), so no delete
--   policy is created.
-- - connections: rows belong to a business (business_id). A signed-in
--   user may select, insert (upsert), and update connections only for
--   a business they own. Token safety is NOT weakened: this file does
--   not grant table-level select on connections, so the column-level
--   lockdown from 005 stands exactly as written (authenticated may
--   select only the CONNECTION_PUBLIC_COLUMNS list; access_token and
--   access_token_ref stay unreadable from the browser, and the token
--   RPCs in 005 stay service_role only). The insert and update grants
--   below exist because the dashboard upserts a connection and clears
--   access_token on disconnect through the signed-in client
--   (upsertConnection and disconnectConnection in src/lib/data.ts);
--   RLS still confines those writes to the user's own businesses.
-- - bookings: already owner-scoped by 009. The two 009 policies are
--   re-asserted below word for word (same names, same checks) so this
--   file is a no-op for bookings where 009 has run, and so the full
--   owner-facing policy set is readable in one place.
-- - anon: no policy is created for anon on any of these four tables,
--   and any anon table privileges are revoked. Public flows never read
--   these tables as anon: the widget and desk read server-side with
--   the service role (api/chat.ts, api/desk.ts), and anon writes go to
--   leads and orders only. service_role is untouched and keeps full
--   access, bypassing RLS as before.
--
-- What this file deliberately does NOT do (brief demands not
-- implemented, with reasons):
-- - It does NOT owner-scope leads or orders. Site leads and orders are
--   the Chatsuki operator's sales pipeline (009 states this plainly):
--   leads carry no business owner at all, and the operator works both
--   tables in the dashboard. Per-owner scoping there would break the
--   operator pipeline. The permissive authenticated policies from 009
--   are left exactly as they are. The known residual exposure, any
--   signed-in account can read the pipeline, is documented in the
--   GT-292 report; closing it needs an operator role concept, which is
--   a product decision, not an RLS edit.
-- - It does NOT touch profiles or subscriptions. Both appear in
--   src/lib/data.ts as types only; no function in the repo reads or
--   writes either table, so there is no access pattern to scope to.
-- - It does NOT change 003, 005, 006, 007, 008, 009, 010, or 011, and
--   it does not drop or rename any policy those files created, other
--   than re-creating the two 009 bookings policies identically.
-- - It cannot verify or repair live-only policies from schema.sql or
--   002_grants.sql, because those files are absent from the repo. If
--   the live database carries an older permissive policy on these
--   tables under an unknown name, this file does not remove it; the
--   verification queries at the bottom list every policy on the four
--   tables so the owner can spot any leftover permissive policy after
--   applying.
--
-- The GRANTs are written out in this file on purpose: the GT-234
-- lesson is that RLS policies without table-level grants fail every
-- REST call with 42501.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Guard: fail loudly, before changing anything, if the tables or the
-- scoping columns this file assumes are not present. The shapes are
-- the ones in src/lib/data.ts (BusinessRow, PriceSheetItemRow,
-- ConnectionRow, BookingRow). Same fail-loud style as the 005 guard.
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.businesses') is null
     or to_regclass('public.price_sheet_items') is null
     or to_regclass('public.connections') is null
     or to_regclass('public.bookings') is null then
    raise exception 'GT-292 012: one or more of public.businesses, public.price_sheet_items, public.connections, public.bookings is missing. Apply schema.sql first, then re-run 012.';
  end if;
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'businesses'
       and column_name = 'owner_id'
  ) then
    raise exception 'GT-292 012: public.businesses.owner_id not found. The owner scoping in this file cannot be applied; stop and check the live businesses shape against BusinessRow in src/lib/data.ts.';
  end if;
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'price_sheet_items'
       and column_name = 'business_id'
  ) or not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'connections'
       and column_name = 'business_id'
  ) or not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'bookings'
       and column_name = 'business_id'
  ) then
    raise exception 'GT-292 012: a business_id column is missing on price_sheet_items, connections, or bookings. Stop and check the live shapes against src/lib/data.ts before re-running 012.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- businesses: owner-scoped select, insert, update. No delete.
-- ---------------------------------------------------------------------------

alter table public.businesses enable row level security;

drop policy if exists "businesses: owner may view own businesses (GT-292)" on public.businesses;
create policy "businesses: owner may view own businesses (GT-292)"
  on public.businesses for select
  to authenticated
  using (owner_id = auth.uid());

drop policy if exists "businesses: owner may create own businesses (GT-292)" on public.businesses;
create policy "businesses: owner may create own businesses (GT-292)"
  on public.businesses for insert
  to authenticated
  with check (owner_id = auth.uid());

drop policy if exists "businesses: owner may update own businesses (GT-292)" on public.businesses;
create policy "businesses: owner may update own businesses (GT-292)"
  on public.businesses for update
  to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

revoke all on public.businesses from anon;
grant select, insert, update on public.businesses to authenticated;
grant select, insert, update, delete on public.businesses to service_role;

-- ---------------------------------------------------------------------------
-- price_sheet_items: owner-scoped through the owning business.
-- Select, insert, update. No delete (deactivation is an update).
-- ---------------------------------------------------------------------------

alter table public.price_sheet_items enable row level security;

drop policy if exists "price_sheet_items: owner may view own business items (GT-292)" on public.price_sheet_items;
create policy "price_sheet_items: owner may view own business items (GT-292)"
  on public.price_sheet_items for select
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = price_sheet_items.business_id and b.owner_id = auth.uid()
    )
  );

drop policy if exists "price_sheet_items: owner may create own business items (GT-292)" on public.price_sheet_items;
create policy "price_sheet_items: owner may create own business items (GT-292)"
  on public.price_sheet_items for insert
  to authenticated
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = price_sheet_items.business_id and b.owner_id = auth.uid()
    )
  );

drop policy if exists "price_sheet_items: owner may update own business items (GT-292)" on public.price_sheet_items;
create policy "price_sheet_items: owner may update own business items (GT-292)"
  on public.price_sheet_items for update
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = price_sheet_items.business_id and b.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = price_sheet_items.business_id and b.owner_id = auth.uid()
    )
  );

revoke all on public.price_sheet_items from anon;
grant select, insert, update on public.price_sheet_items to authenticated;
grant select, insert, update, delete on public.price_sheet_items to service_role;

-- ---------------------------------------------------------------------------
-- connections: owner-scoped through the owning business.
-- Select, insert (the dashboard upsert also needs the update policy),
-- update. IMPORTANT: no table-level select grant is issued here, so
-- the 005 column-level lockdown is preserved; the select grant below
-- re-asserts exactly the 005 public column list and nothing more.
-- access_token and access_token_ref are never granted to anon or
-- authenticated, and no anon policy or grant is created at all.
-- ---------------------------------------------------------------------------

alter table public.connections enable row level security;

drop policy if exists "connections: owner may view own business connections (GT-292)" on public.connections;
create policy "connections: owner may view own business connections (GT-292)"
  on public.connections for select
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = connections.business_id and b.owner_id = auth.uid()
    )
  );

drop policy if exists "connections: owner may create own business connections (GT-292)" on public.connections;
create policy "connections: owner may create own business connections (GT-292)"
  on public.connections for insert
  to authenticated
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = connections.business_id and b.owner_id = auth.uid()
    )
  );

drop policy if exists "connections: owner may update own business connections (GT-292)" on public.connections;
create policy "connections: owner may update own business connections (GT-292)"
  on public.connections for update
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = connections.business_id and b.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = connections.business_id and b.owner_id = auth.uid()
    )
  );

revoke all on public.connections from anon;
grant select (
  id, business_id, type, status, external_id, external_label,
  token_expires_at, metadata, connected_at, created_at, updated_at
) on public.connections to authenticated;
grant insert, update on public.connections to authenticated;
grant select, insert, update, delete on public.connections to service_role;

-- ---------------------------------------------------------------------------
-- bookings: re-assert the two owner-scoped policies from 009, unchanged
-- (same names, same checks). Where 009 has run this section is a no-op
-- in effect; it keeps the owner-facing policy set complete in one file.
-- No insert or delete policy is created: desk and Messenger booking
-- writes run server-side with the service role.
-- ---------------------------------------------------------------------------

alter table public.bookings enable row level security;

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

revoke all on public.bookings from anon;
grant select, update on public.bookings to authenticated;
grant select, insert, update, delete on public.bookings to service_role;

-- ===========================================================================
-- Verification after applying (run as checks, expect the noted results):
--   a) Policy inventory: the query below must list the GT-292 policies
--      above plus the two GT-291 bookings policies, and must NOT list
--      any policy on these four tables that grants anon access or uses
--      a bare "true" check for authenticated. Any extra permissive
--      policy found here is a live-only leftover from schema.sql or
--      002_grants.sql and needs an owner decision before removal.
--        select tablename, policyname, roles, cmd, qual, with_check
--          from pg_policies
--         where schemaname = 'public'
--           and tablename in ('businesses', 'price_sheet_items',
--                             'connections', 'bookings')
--         order by tablename, policyname;
--   b) As the anon key (REST): GET on businesses, price_sheet_items,
--      connections, and bookings must all stay 401 or 42501.
--   c) As an authenticated owner JWT: GET /rest/v1/businesses returns
--      only rows with owner_id equal to that user; inserting a business
--      with a different owner_id must fail; price_sheet_items and
--      connections reads for another owner's business return no rows.
--   d) Token safety, unchanged from 005: as an authenticated JWT,
--      selecting access_token or access_token_ref from connections
--      must fail with a permission error, and POST
--      /rest/v1/rpc/get_connection_token must fail (execute is
--      service_role only).
-- ===========================================================================

-- ===========================================================================
-- CHATSUKI - 000: base schema reference (GT-303)
-- Run once in the Supabase SQL Editor, BEFORE the numbered sequence
-- 007 to 015. On the live project this file is safe to run at any time:
-- every statement below is idempotent.
--
-- What this file is: the base schema reference for every public table
-- the app's data layer and the keepalive workflow read or write, in
-- the places where no numbered migration in this repo creates them.
-- It is derived from the code, not from memory:
-- - src/lib/data.ts: the row types ProfileRow, BusinessRow,
--   PriceSheetItemRow, and ConnectionRow, plus the SubscriptionPlan
--   and SubscriptionStatus types behind public.subscriptions.
-- - The api handlers (api/chat.ts, api/desk.ts and friends), which
--   read and write these tables server-side with the service role.
-- - .github/workflows/supabase-keepalive.yml, which uses the ANON key
--   to SELECT id, pinged_at from public.keepalive and to INSERT a row
--   with the body {"source":"github-actions"}.
--
-- What this file does on a fresh Supabase project: it creates the
-- tables, the connection_type enum, row level security, the
-- owner-scoped policies, and the grants that the numbered migrations
-- 007 to 015 then assume are already in place.
--
-- What this file does on the live project: nothing destructive. Every
-- create is "if not exists", every policy is dropped by name and
-- re-created with the same check, and every grant is a re-assertion.
-- This file NEVER alters or drops an existing table or column, and it
-- never changes the type or default of an existing column.
--
-- Deliberately NOT in this file:
-- - public.leads and public.orders: migrations 007 and 008 own those
--   tables; 009, 010, and 013 own their policies.
-- - public.bookings: migration 007 owns the table; 009 and 012 own
--   its policies.
-- - public.profiles.is_operator: migration 015 adds that column and
--   the operator lockdown that goes with it. It is not created here.
-- - The token RPCs (set_connection_token, get_connection_token,
--   clear_connection_token): migration 005 owns them.
--
-- Policy names for businesses, price_sheet_items, and connections
-- mirror database/012_owner_scoped_rls.sql exactly (GT-292 names and
-- checks), so running 000 and then 012 leaves the same policy set.
-- Profiles and subscriptions policies are new in GT-303 and carry the
-- (GT-303) suffix. The keepalive policies exist so the GitHub Actions
-- workflow can ping with the anon key and nothing more.
--
-- The GRANTs are written out in this file on purpose: the GT-234
-- lesson is that RLS policies without table-level grants fail every
-- REST call with 42501.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Guard: fail loudly, before changing anything, if the auth schema this
-- file references is not present. Same fail-loud do-block style as
-- database/014_business_pilot_confirmation.sql. On any real Supabase
-- project auth.users always exists; this guard only fires on a plain
-- Postgres database, where the foreign keys below could not resolve.
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regclass('auth.users') is null then
    raise exception 'GT-303 000: auth.users is missing. This file targets a Supabase project; apply it there, not on a plain Postgres database.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- profiles: one row per signed-in user, keyed by the auth user id.
-- A user may view, insert, and update only their own row. There is no
-- delete policy: the row goes away through the auth.users cascade.
-- is_operator is NOT created here; migration 015 adds it.
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles: owners may view their own row (GT-303)" on public.profiles;
create policy "profiles: owners may view their own row (GT-303)"
  on public.profiles for select
  to authenticated
  using (id = auth.uid());

drop policy if exists "profiles: owners may insert their own row (GT-303)" on public.profiles;
create policy "profiles: owners may insert their own row (GT-303)"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

drop policy if exists "profiles: owners may update their own row (GT-303)" on public.profiles;
create policy "profiles: owners may update their own row (GT-303)"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

revoke all on public.profiles from anon;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles to service_role;

-- ---------------------------------------------------------------------------
-- businesses: owner-scoped select, insert, update. No delete.
-- Policies and grants mirror database/012_owner_scoped_rls.sql
-- exactly: same GT-292 policy names, same checks, same grants. The
-- app never deletes a business, so no delete policy is created.
-- pilot_confirmed_at is part of the base shape here; migration 014
-- re-adds it with "if not exists" for projects that predate it.
-- ---------------------------------------------------------------------------

create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  category text not null,
  facebook_page_id text,
  facebook_page_name text,
  timezone text not null default 'Asia/Manila',
  opening_hours jsonb not null default '{}'::jsonb,
  is_active boolean not null default true,
  pilot_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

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
-- Select, insert, update. No delete (deactivation is an update of
-- is_active). Policies and grants mirror 012 exactly.
-- ---------------------------------------------------------------------------

create table if not exists public.price_sheet_items (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  name text not null,
  description text,
  price numeric(12,2) not null default 0,
  currency text not null default 'PHP',
  unit text,
  group_label text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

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
-- The connection_type enum is created first, guarded by a pg_type
-- existence check in the same do-block style 005 uses for its Vault
-- guard, so re-runs never fail on the existing type.
-- Token safety: there is NO table-level select grant to authenticated.
-- The select grant below is column-level and lists exactly the
-- CONNECTION_PUBLIC_COLUMNS from src/lib/data.ts, the same list 005
-- and 012 use. access_token and access_token_ref stay readable only
-- by service_role. access_token_ref is part of the base shape here;
-- migration 005 re-adds it with "if not exists".
-- ---------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1 from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public' and t.typname = 'connection_type'
  ) then
    create type public.connection_type as enum ('facebook_page', 'google_calendar', 'telegram');
  end if;
end $$;

create table if not exists public.connections (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  type public.connection_type not null,
  status text not null default 'disconnected',
  external_id text,
  external_label text,
  access_token text,
  access_token_ref uuid,
  token_expires_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  connected_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (business_id, type)
);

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
grant insert, update, delete on public.connections to authenticated;
grant select, insert, update, delete on public.connections to service_role;

-- ---------------------------------------------------------------------------
-- subscriptions: one row per business (business_id is unique). The
-- plan and status checks encode the SubscriptionPlan and
-- SubscriptionStatus types from src/lib/data.ts. Policies are
-- owner-scoped through the owning business, using the same
-- exists-subquery pattern 012 uses for price_sheet_items. Select,
-- insert, update; no delete.
-- ---------------------------------------------------------------------------

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null unique references public.businesses(id) on delete cascade,
  plan text not null check (plan in ('pilot', 'regular')),
  status text not null default 'pilot_pending'
    check (status in ('pilot_pending', 'active', 'past_due', 'cancelled')),
  setup_fee_php integer,
  pilot_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.subscriptions enable row level security;

drop policy if exists "subscriptions: owner may view own business subscription (GT-303)" on public.subscriptions;
create policy "subscriptions: owner may view own business subscription (GT-303)"
  on public.subscriptions for select
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = subscriptions.business_id and b.owner_id = auth.uid()
    )
  );

drop policy if exists "subscriptions: owner may create own business subscription (GT-303)" on public.subscriptions;
create policy "subscriptions: owner may create own business subscription (GT-303)"
  on public.subscriptions for insert
  to authenticated
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = subscriptions.business_id and b.owner_id = auth.uid()
    )
  );

drop policy if exists "subscriptions: owner may update own business subscription (GT-303)" on public.subscriptions;
create policy "subscriptions: owner may update own business subscription (GT-303)"
  on public.subscriptions for update
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = subscriptions.business_id and b.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = subscriptions.business_id and b.owner_id = auth.uid()
    )
  );

revoke all on public.subscriptions from anon;
grant select, insert, update on public.subscriptions to authenticated;
grant select, insert, update, delete on public.subscriptions to service_role;

-- ---------------------------------------------------------------------------
-- keepalive: the GitHub Actions keep-alive target. The workflow
-- (.github/workflows/supabase-keepalive.yml) runs every 2 days with
-- the ANON key only: it SELECTs id, pinged_at and INSERTs a row with
-- source 'github-actions', so the project never hits Supabase's
-- inactivity pause. The two anon policies below grant exactly that
-- and nothing else: anon may read the ping log and may insert only
-- rows whose source is 'github-actions'. No authenticated policies
-- are needed; the dashboard never touches this table.
-- ---------------------------------------------------------------------------

create table if not exists public.keepalive (
  id bigint generated by default as identity primary key,
  pinged_at timestamptz not null default now(),
  source text
);

alter table public.keepalive enable row level security;

drop policy if exists "keepalive: anon may read (GT-303)" on public.keepalive;
create policy "keepalive: anon may read (GT-303)"
  on public.keepalive for select
  to anon
  using (true);

drop policy if exists "keepalive: anon may insert github-actions pings only (GT-303)" on public.keepalive;
create policy "keepalive: anon may insert github-actions pings only (GT-303)"
  on public.keepalive for insert
  to anon
  with check (source = 'github-actions');

revoke all on public.keepalive from anon;
grant select, insert on public.keepalive to anon;
grant select, insert, update, delete on public.keepalive to service_role;

-- ===========================================================================
-- Verification after applying (run as checks, expect the noted results):
--   a) Policy inventory: the query below must list the GT-292 policies
--      for businesses, price_sheet_items, and connections, the GT-303
--      policies for profiles, subscriptions, and keepalive, and must
--      NOT list any other policy on these six tables that grants anon
--      access beyond the two keepalive policies.
--        select tablename, policyname, roles, cmd, qual, with_check
--          from pg_policies
--         where schemaname = 'public'
--           and tablename in ('profiles', 'businesses',
--                             'price_sheet_items', 'connections',
--                             'subscriptions', 'keepalive')
--         order by tablename, policyname;
--   b) As the anon key (REST): GET on profiles, businesses,
--      price_sheet_items, connections, and subscriptions must all stay
--      401 or 42501; GET /rest/v1/keepalive?select=id,pinged_at must
--      return 200, and POST /rest/v1/keepalive with the body
--      {"source":"github-actions"} must return 201, while the same
--      POST with any other source value must fail.
--   c) As an authenticated owner JWT: GET /rest/v1/businesses returns
--      only rows with owner_id equal to that user; price_sheet_items,
--      connections, and subscriptions reads for another owner's
--      business return no rows.
--   d) Token safety, unchanged from 005: as an authenticated JWT,
--      selecting access_token or access_token_ref from connections
--      must fail with a permission error.
-- ===========================================================================

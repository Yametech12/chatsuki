-- ===========================================================================
-- CHATSUKI - 003: leads table (GT-236, conversion Fix 1)
-- Run once in the Supabase SQL Editor, AFTER schema.sql and 002_grants.sql.
--
-- Why this exists: the in-site widget lead flow collects a setup call
-- request (name, mobile, business type, preferred schedule) and, until now,
-- the answers stayed on the visitor's device. This table is the real
-- terminus: the widget inserts one row per completed lead, as the anon
-- role, and the row is the owner's record of the request.
--
-- Access rules, deliberately minimal:
-- - anon may INSERT only. There is no anon select, update, or delete
--   policy, so a lead can be submitted but never read back, edited, or
--   removed through the public API.
-- - service_role keeps full access (002_grants.sql already grants it on
--   all public tables), so the owner-side alert and any dashboard read
--   run server-side, never from the browser.
-- - The GRANT is written out in this file on purpose: the GT-234 lesson
--   is that RLS policies without table-level grants fail every REST call
--   with 42501.
--
-- Columns follow the lead flow exactly. mobile is included beyond the
-- original column list because the flow collects and validates it, and a
-- setup call request the team cannot call back is not a lead.
-- ===========================================================================

create extension if not exists pgcrypto;

create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text,
  mobile text,
  business_type text,
  schedule text,
  language text,
  source text not null default 'site-widget'
);

alter table public.leads enable row level security;

-- anon: insert only. No other policy is created for any role here, so
-- select, update, and delete stay closed to anon and authenticated.
drop policy if exists "leads: anyone may submit a lead" on public.leads;
create policy "leads: anyone may submit a lead"
  on public.leads for insert
  to anon
  with check (true);

-- Table-level grants (see the header: policies alone are not enough).
grant insert on public.leads to anon;
grant select, insert, update, delete on public.leads to service_role;

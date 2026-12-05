-- ===========================================================================
-- CHATSUKI - 021: agent API keys (GT-324, Chatsuki Agent API)
-- Run once in the Supabase SQL Editor, AFTER 019_orders_business_id.sql
-- (and therefore after the full earlier sequence through 018). Owner
-- applied by hand, like every file in this folder; nothing in the repo
-- applies it automatically.
--
-- STATUS: draft prepared by GT-324. Until the owner applies this file,
-- no agent key can authenticate: the API code fails closed (every
-- request is a 401) because the key table does not exist yet. Applying
-- the code first and this file later is therefore safe.
--
-- Why this exists: the owner ordered an API that lets a Chatsuki
-- client's own AI agent connect to that client's Chatsuki account
-- (Dec 5, 2026), plus an MCP connector on the same key. A key belongs
-- to exactly one business, and every API query is filtered by the
-- key's business_id, so cross-client access is impossible by
-- construction, not by promise.
--
-- What this file does, and only this:
-- 1. Creates public.agent_api_keys: one row per issued key. Only the
--    SHA-256 hash of the key is stored (key_hash, unique); the raw key
--    is shown to the client once at creation and never stored.
--    revoked_at ends a key without deleting its history;
--    last_used_at is stamped by the API on each authenticated call.
-- 2. Creates public.agent_api_audit: one row per authenticated API
--    call (key, business, endpoint, method, HTTP status). The API
--    writes it best-effort with the service role; a failed audit write
--    never fails the request.
-- 3. Adds a NULLABLE business_id to public.leads, with an index. The
--    leads table (003) predates per-business data: the site widget's
--    leads are Chatsuki's own and carry business_id NULL forever. The
--    column exists so a lead explicitly linked to a client business
--    can be read by that business's key, and so the agent leads
--    endpoint can filter by business like bookings and orders do.
--    This is the same move 019 made for orders, for the same reason.
--    No existing row changes and no policy changes.
--
-- Access rules, deliberately minimal, mirroring 007 bookings and
-- 011 rate_limits:
-- - RLS is enabled on both new tables and NO policy is created for
--   anon or authenticated, and table privileges are revoked from
--   them, so the public API cannot read or write keys or audit rows
--   at all. Every key lookup, audit write, and key administration
--   step runs server-side with the service role.
-- - Key creation for v1 is an operator step in the SQL Editor (see
--   docs/agent-api.md for the exact insert, which hashes the raw key
--   with pgcrypto at insert time). There is no key-issuing UI yet.
-- - The GRANTs are written out in this file on purpose: the GT-234
--   lesson is that RLS policies without table-level grants fail every
--   REST call with 42501.
-- ===========================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Guard: fail loudly, before changing anything, if the tables this
-- file assumes are not present. Same fail-loud style as 012 and 019.
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.businesses') is null then
    raise exception 'GT-324 021: public.businesses is missing. Apply schema.sql first, then re-run 021.';
  end if;
  if to_regclass('public.leads') is null then
    raise exception 'GT-324 021: public.leads is missing. Apply 003_leads.sql first, then re-run 021.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 1. The keys table. key_hash is the SHA-256 hex of the raw key; the
-- unique constraint doubles as the lookup index the API authenticates
-- with. The business index serves per-business key administration.
-- ---------------------------------------------------------------------------

create table if not exists public.agent_api_keys (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses(id) on delete cascade,
  key_hash text not null unique,
  label text,
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  last_used_at timestamptz
);

create index if not exists agent_api_keys_business_idx
  on public.agent_api_keys (business_id);

alter table public.agent_api_keys enable row level security;

-- No anon or authenticated policies: keys are service-role only.
revoke all on public.agent_api_keys from public, anon, authenticated;
grant select, insert, update, delete on public.agent_api_keys to service_role;

-- ---------------------------------------------------------------------------
-- 2. The audit table. One row per authenticated API call, written
-- best-effort by the API with the service role.
-- ---------------------------------------------------------------------------

create table if not exists public.agent_api_audit (
  id uuid primary key default gen_random_uuid(),
  key_id uuid not null references public.agent_api_keys(id) on delete cascade,
  business_id uuid not null references public.businesses(id) on delete cascade,
  endpoint text not null,
  method text not null,
  status integer not null,
  created_at timestamptz not null default now()
);

create index if not exists agent_api_audit_key_created_idx
  on public.agent_api_audit (key_id, created_at desc);

create index if not exists agent_api_audit_business_created_idx
  on public.agent_api_audit (business_id, created_at desc);

alter table public.agent_api_audit enable row level security;

-- No anon or authenticated policies: audit rows are service-role only.
revoke all on public.agent_api_audit from public, anon, authenticated;
grant select, insert, update, delete on public.agent_api_audit to service_role;

-- ---------------------------------------------------------------------------
-- 3. leads.business_id. Nullable, IF NOT EXISTS, so a re-run of this
-- file is a no-op. Existing site-widget leads keep NULL and are never
-- returned to any agent key.
-- ---------------------------------------------------------------------------

alter table public.leads
  add column if not exists business_id uuid
    references public.businesses(id) on delete cascade;

create index if not exists leads_business_idx
  on public.leads (business_id);

-- ===========================================================================
-- Verification after applying (run as checks, expect the noted results):
--   a) Both tables exist with RLS on:
--        select relname, relrowsecurity from pg_class
--         where relname in ('agent_api_keys', 'agent_api_audit');
--      Expect two rows, relrowsecurity true for both.
--   b) The leads column exists and is nullable:
--        select column_name, data_type, is_nullable
--          from information_schema.columns
--         where table_schema = 'public' and table_name = 'leads'
--           and column_name = 'business_id';
--      Expect one row: uuid, YES.
--   c) As the anon key (REST): GET /rest/v1/agent_api_keys must be
--      denied, exactly like bookings. As the service role key, the
--      same GET succeeds.
--   d) Issue a test key with the insert in docs/agent-api.md, call
--      GET /api/agent/bookings with it, and confirm one row lands in
--      agent_api_audit and last_used_at is stamped on the key row.
-- ===========================================================================

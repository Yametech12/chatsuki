-- =====================================================================
-- 005_token_storage.sql  (GT-245, Chatsuki client dashboard go-live)
--
-- Purpose: connection tokens (Facebook Page tokens, Google refresh
-- tokens) stop living in the plaintext public.connections.access_token
-- column. The token itself moves into Supabase Vault (encrypted at rest,
-- readable only through vault.decrypted_secrets by roles with Vault
-- access); the connections row keeps only access_token_ref, the Vault
-- secret id, which is useless without Vault access.
--
-- What this file does:
--   1. Fails loudly if the Vault schema is missing on this project.
--   2. Adds public.connections.access_token_ref (uuid).
--   3. Adds three security definer functions, executable ONLY by
--      service_role: set_connection_token, get_connection_token,
--      clear_connection_token. Server code (Vercel functions holding the
--      service role key) is the only caller; the browser can never call
--      them, and no token value ever travels to the browser.
--   4. Locks down browser reads of public.connections at the column
--      level: the authenticated role may SELECT only the public column
--      list the app already uses (the CONNECTION_PUBLIC_COLUMNS list in
--      src/lib/data.ts). access_token and access_token_ref are excluded.
--      New columns added later are unreadable by authenticated until
--      explicitly granted, which is the safe default.
--
-- Apply AFTER schema.sql, 002_grants.sql, 003_leads.sql and
-- 004_lead_alert_feed.sql, in the Supabase SQL Editor (Project chatsuki,
-- ref mojbuyhrhezrtgzljpnh) or through a service role connection.
--
-- Existing behavior preserved: RLS policies on connections are untouched
-- (column privileges and RLS compose; both must allow a read). The
-- legacy access_token column is kept for backward compatibility; the
-- token functions null it whenever they write, and a later migration can
-- drop the column once every writer uses set_connection_token.
-- =====================================================================

-- 1) Guard: Vault must exist, otherwise stop before changing anything.
do $$
begin
  if not exists (select 1 from pg_namespace where nspname = 'vault') then
    raise exception 'Supabase Vault schema not found on this project. Enable Vault first (Dashboard: Database, Vault), then re-run 005.';
  end if;
  if not exists (
    select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'vault' and p.proname = 'create_secret'
  ) then
    raise exception 'vault.create_secret not found. Vault looks incomplete; stop and check the Vault installation before re-running 005.';
  end if;
end $$;

-- 2) Reference column.
alter table public.connections
  add column if not exists access_token_ref uuid;

comment on column public.connections.access_token_ref is
  'GT-245: id of the Vault secret holding this connection token. The token itself lives only in Vault. Never select this column for the browser.';

-- 3) Server-only token functions.
create or replace function public.set_connection_token(
  p_business_id uuid,
  p_type public.connection_type,
  p_token text
) returns uuid
language plpgsql
security definer
set search_path = public, vault
as $$
declare
  v_ref uuid;
  v_name text := 'connection:' || p_business_id::text || ':' || p_type::text;
begin
  if not exists (
    select 1 from public.connections
     where business_id = p_business_id and type = p_type
  ) then
    raise exception 'no connections row for business % and type %', p_business_id, p_type;
  end if;

  select access_token_ref into v_ref
    from public.connections
   where business_id = p_business_id and type = p_type;

  if v_ref is not null then
    perform vault.update_secret(v_ref, p_token, v_name);
  else
    v_ref := vault.create_secret(p_token, v_name, 'Chatsuki connection token');
  end if;

  update public.connections
     set access_token_ref = v_ref,
         access_token = null,
         updated_at = now()
   where business_id = p_business_id and type = p_type;

  return v_ref;
end;
$$;

create or replace function public.get_connection_token(
  p_business_id uuid,
  p_type public.connection_type
) returns text
language plpgsql
security definer
set search_path = public, vault
as $$
declare
  v_ref uuid;
  v_token text;
begin
  select access_token_ref into v_ref
    from public.connections
   where business_id = p_business_id and type = p_type;
  if v_ref is null then
    return null;
  end if;
  select decrypted_secret into v_token
    from vault.decrypted_secrets
   where id = v_ref;
  return v_token;
end;
$$;

create or replace function public.clear_connection_token(
  p_business_id uuid,
  p_type public.connection_type
) returns void
language plpgsql
security definer
set search_path = public, vault
as $$
declare
  v_ref uuid;
begin
  select access_token_ref into v_ref
    from public.connections
   where business_id = p_business_id and type = p_type;
  if v_ref is not null then
    delete from vault.secrets where id = v_ref;
  end if;
  update public.connections
     set access_token_ref = null,
         access_token = null,
         updated_at = now()
   where business_id = p_business_id and type = p_type;
end;
$$;

revoke all on function public.set_connection_token(uuid, public.connection_type, text)
  from public, anon, authenticated;
revoke all on function public.get_connection_token(uuid, public.connection_type)
  from public, anon, authenticated;
revoke all on function public.clear_connection_token(uuid, public.connection_type)
  from public, anon, authenticated;
grant execute on function public.set_connection_token(uuid, public.connection_type, text)
  to service_role;
grant execute on function public.get_connection_token(uuid, public.connection_type)
  to service_role;
grant execute on function public.clear_connection_token(uuid, public.connection_type)
  to service_role;

-- 4) Column-level lockdown for browser reads of connections.
--    Matches CONNECTION_PUBLIC_COLUMNS in src/lib/data.ts exactly.
revoke select on public.connections from anon, authenticated;
grant select (
  id, business_id, type, status, external_id, external_label,
  token_expires_at, metadata, connected_at, created_at, updated_at
) on public.connections to authenticated;

-- =====================================================================
-- Verification after applying (run as checks, expect the noted results):
--   a) As the anon key (REST): GET /rest/v1/connections?select=* must
--      stay 401 (RLS has no anon policy and no anon grant).
--   b) As an authenticated owner JWT: selecting the public column list
--      works for own rows; adding access_token or access_token_ref to
--      the select must fail with a permission error.
--   c) As an authenticated JWT: POST /rest/v1/rpc/get_connection_token
--      must fail (execute revoked); the same call with the service role
--      key succeeds.
-- =====================================================================

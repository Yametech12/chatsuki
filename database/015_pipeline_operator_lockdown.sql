-- ===========================================================================
-- CHATSUKI - 015: pipeline operator lockdown and Vault purge RPC (GT-303)
-- Run once in the Supabase SQL Editor, AFTER 000 (the base schema
-- reference) and the numbered sequence 007 to 014. This file is the
-- last step of the activation sequence.
--
-- Why this exists: migration 009 opened the sales pipeline (public.leads
-- and public.orders) to every signed-in account, and 012 documented
-- that as a known residual exposure: any signed-in Chatsuki account
-- could read the whole pipeline, because the repo had no operator
-- role concept to scope to. This file adds that concept and closes
-- the exposure:
--
-- - public.profiles gains is_operator. Only the service role, or
--   direct SQL run as the postgres role, may set it; a trigger
--   silently reverts any other attempt to change it, and the
--   profiles insert policy forbids self-assigning it at row creation.
-- - public.is_chatsuki_operator() reports the flag for the signed-in
--   user, and the leads and orders pipeline policies from 009 are
--   replaced with operator-only versions.
-- - public.orders gains owner_id, and business owners may view their
--   own orders. Nothing here creates an owner write path on orders.
-- - public.owner_disconnect_connection() gives a business owner a
--   disconnect RPC that also purges the connection's Vault secret.
--
-- What this file deliberately does NOT do:
-- - It does NOT touch the anon insert policies on leads (007 and 010
--   own them) or on orders (008 and 013 own it). Public intake keeps
--   working exactly as before; only signed-in reads and status
--   updates change.
-- - It does NOT touch any bookings policy (009 and 012 own those).
-- - It does NOT grant the operator flag to anyone. After applying,
--   the owner flags the operator accounts by hand, for example:
--     update public.profiles set is_operator = true
--      where email = 'operator@example.com';
--   Until that update runs, no signed-in account can read the
--   pipeline from the dashboard; server-side api handlers keep
--   working because the service role bypasses RLS.
--
-- The leads and orders table grants (select, update to authenticated)
-- were already issued by 009, so this file states that in a comment
-- at the relevant sections instead of re-granting.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Guard: fail loudly, before changing anything, if the tables this
-- file assumes are not present. Same fail-loud do-block style as
-- database/014_business_pilot_confirmation.sql.
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.profiles') is null
     or to_regclass('public.leads') is null
     or to_regclass('public.orders') is null then
    raise exception 'GT-303 015: one or more of public.profiles, public.leads, public.orders is missing. Apply 000 and the earlier migrations first, then re-run 015.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- is_operator: the operator flag on profiles. Default false, so every
-- existing profile starts as a non-operator.
-- ---------------------------------------------------------------------------

alter table public.profiles
  add column if not exists is_operator boolean not null default false;

-- ---------------------------------------------------------------------------
-- Operator-flag self-assignment guard, part 1: harden the GT-303 base
-- profiles policies from 000. The insert policy now also requires
-- is_operator = false, so a user creating their own profile row can
-- never create it pre-flagged. The update policy keeps the same
-- owner check; the trigger below does the real flag protection on
-- update, because a policy check alone cannot compare the old and
-- new flag values.
-- ---------------------------------------------------------------------------

drop policy if exists "profiles: owners may insert their own row (GT-303)" on public.profiles;
create policy "profiles: owners may insert their own row (GT-303)"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid() and is_operator = false);

drop policy if exists "profiles: owners may update their own row (GT-303)" on public.profiles;
create policy "profiles: owners may update their own row (GT-303)"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- Operator-flag self-assignment guard, part 2: the trigger. On UPDATE,
-- if is_operator would change and the caller is not the service role,
-- the new value is silently replaced with the old one (the rest of
-- the update still goes through). Direct SQL via the postgres role
-- has no JWT, so auth.role() is null there; that case is treated as
-- privileged, the same as service_role, because only the project
-- owner can run it. That is why the coalesce default below is
-- 'service_role' rather than an empty string: null must mean
-- privileged here, not blocked.
-- ---------------------------------------------------------------------------

create or replace function public.guard_profile_operator_flag()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.is_operator is distinct from old.is_operator
     and coalesce(auth.role(), 'service_role') <> 'service_role' then
    new.is_operator := old.is_operator;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_operator_flag on public.profiles;
create trigger profiles_guard_operator_flag
  before update on public.profiles
  for each row execute function public.guard_profile_operator_flag();

-- ---------------------------------------------------------------------------
-- is_chatsuki_operator(): the one check the pipeline policies below
-- use. Security definer so the policy can read profiles without
-- depending on the caller's own profiles policies; execute is granted
-- to authenticated and service_role only.
-- ---------------------------------------------------------------------------

create or replace function public.is_chatsuki_operator()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_operator
  );
$$;

revoke execute on function public.is_chatsuki_operator() from public;
grant execute on function public.is_chatsuki_operator() to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- leads lockdown: replace the two permissive GT-291 policies from 009
-- (exact names as written in 009) with operator-only versions. The
-- anon insert policies from 007 and 010 are NOT touched. Grants:
-- select and update to authenticated were already granted by 009, so
-- no grant is repeated here.
-- ---------------------------------------------------------------------------

drop policy if exists "leads: signed-in users may view the pipeline (GT-291)" on public.leads;
drop policy if exists "leads: signed-in users may update status (GT-291)" on public.leads;

drop policy if exists "leads: operators may view the pipeline (GT-303)" on public.leads;
create policy "leads: operators may view the pipeline (GT-303)"
  on public.leads for select
  to authenticated
  using (public.is_chatsuki_operator());

drop policy if exists "leads: operators may update pipeline status (GT-303)" on public.leads;
create policy "leads: operators may update pipeline status (GT-303)"
  on public.leads for update
  to authenticated
  using (public.is_chatsuki_operator())
  with check (public.is_chatsuki_operator());

-- ---------------------------------------------------------------------------
-- orders: owner_id link, then the same lockdown as leads. owner_id is
-- nullable and set null if the auth user is deleted, so historical
-- orders survive account removal. The two permissive GT-291 policies
-- from 009 are replaced with operator-only versions, and owners gain
-- a read-only view of their own orders. The anon insert policy from
-- 008 and 013 is NOT touched, and no bookings policy is touched.
-- Grants: select and update to authenticated were already granted by
-- 009, so no grant is repeated here.
-- ---------------------------------------------------------------------------

alter table public.orders
  add column if not exists owner_id uuid references auth.users(id) on delete set null;

drop policy if exists "orders: signed-in users may view the pipeline (GT-291)" on public.orders;
drop policy if exists "orders: signed-in users may update status (GT-291)" on public.orders;

drop policy if exists "orders: operators may view the pipeline (GT-303)" on public.orders;
create policy "orders: operators may view the pipeline (GT-303)"
  on public.orders for select
  to authenticated
  using (public.is_chatsuki_operator());

drop policy if exists "orders: operators may update pipeline status (GT-303)" on public.orders;
create policy "orders: operators may update pipeline status (GT-303)"
  on public.orders for update
  to authenticated
  using (public.is_chatsuki_operator())
  with check (public.is_chatsuki_operator());

drop policy if exists "orders: owners may view their own orders (GT-303)" on public.orders;
create policy "orders: owners may view their own orders (GT-303)"
  on public.orders for select
  to authenticated
  using (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Vault purge RPC: owner-initiated disconnect that also purges the
-- Vault secret. The dashboard disconnect path in src/lib/data.ts
-- (disconnectConnection) clears the plaintext fields on the row, but
-- it cannot delete the Vault secret from 005; this RPC closes that
-- gap. It checks business ownership against auth.uid() itself, so
-- only the business owner can call it successfully. Distinct from
-- clear_connection_token in 005, which is service_role only and does
-- no ownership check because server code is its only caller.
-- ---------------------------------------------------------------------------

create or replace function public.owner_disconnect_connection(
  p_business_id uuid,
  p_type text
) returns void
language plpgsql
security definer
set search_path = public, vault
as $$
declare
  v_owner uuid;
  v_ref uuid;
begin
  select owner_id into v_owner
    from public.businesses
   where id = p_business_id;

  if v_owner is null or v_owner <> auth.uid() then
    raise exception 'not the business owner';
  end if;

  select access_token_ref into v_ref
    from public.connections
   where business_id = p_business_id and type::text = p_type;

  if v_ref is not null then
    delete from vault.secrets where id = v_ref;
  end if;

  update public.connections
     set status = 'disconnected',
         access_token = null,
         access_token_ref = null,
         token_expires_at = null,
         updated_at = now()
   where business_id = p_business_id and type::text = p_type;
end;
$$;

comment on function public.owner_disconnect_connection(uuid, text) is
  'GT-303: owner-initiated connection disconnect that also purges the Vault secret holding the token. Callable by the business owner only (ownership is checked against auth.uid() inside). Distinct from the service_role-only clear_connection_token in 005, which server code calls.';

revoke execute on function public.owner_disconnect_connection(uuid, text) from public, anon;
grant execute on function public.owner_disconnect_connection(uuid, text) to authenticated;

-- ===========================================================================
-- Verification after applying (run as checks, expect the noted results):
--   a) Policy inventory: leads and orders must list the GT-303
--      operator policies (plus the untouched anon insert policies from
--      007, 008, 010, and 013) and must NOT list the GT-291
--      signed-in pipeline policies anymore.
--        select tablename, policyname, roles, cmd, qual, with_check
--          from pg_policies
--         where schemaname = 'public' and tablename in ('leads', 'orders')
--         order by tablename, policyname;
--   b) As an authenticated NON-operator JWT: GET /rest/v1/leads and
--      GET /rest/v1/orders return no rows; PATCH on either fails.
--   c) As an authenticated operator JWT (is_operator = true): leads
--      and orders reads and status updates work as they did under 009.
--   d) Flag protection: as an authenticated JWT, updating your own
--      profile with is_operator = true leaves the stored value false;
--      inserting a new profile row with is_operator = true fails.
--   e) As an authenticated owner JWT: POST
--      /rest/v1/rpc/owner_disconnect_connection for your own business
--      disconnects the connection and removes its Vault secret; the
--      same call for another owner's business raises
--      'not the business owner'. As anon, the RPC call must fail.
-- ===========================================================================

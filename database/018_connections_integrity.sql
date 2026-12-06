-- ===========================================================================
-- CHATSUKI - 018: connections integrity (audit fix)
-- Run once in the Supabase SQL Editor, AFTER 012 and 015. Do not re-run 012
-- afterwards: it re-grants table-level insert and update on connections and
-- recreates the permissive owner policies this file replaces.
--
-- LIVE APPLICATION NOTE (Dec 6, 2026, GT-330): in the live database,
-- connections.status is the enum public.connection_status, whose values
-- were only ('connected', 'disconnected', 'error') - 'pending' was
-- missing, so this file failed with 22P02 on its first live run and
-- rolled back cleanly. Before running this file, add the missing value
-- OUTSIDE any transaction block (ALTER TYPE ADD VALUE cannot run
-- inside one):
--   alter type public.connection_status add value if not exists 'pending';
-- The app code (ConnectionStatus in src/lib/data.ts, GT-308) already
-- writes 'pending' for a saved-but-unconnected Telegram handle, so the
-- enum needs the value regardless of this file.
--
-- The problem (audit finding 1): migration 012 lets any signed-in owner
-- insert and update ANY column of their own connections row, including
-- external_id (the Facebook Page ID the Messenger webhook routes on) and
-- status. Nothing made a Page ID unique, and the webhook resolves a Page
-- with "type = facebook_page and external_id = <pageId> limit 1" and no
-- ordering. So any account that can sign in with Google could create a
-- business, claim another business's public Page ID with status
-- "connected", and have that Page's customer messages, names, and mobile
-- numbers routed into the attacker's business and dashboard.
--
-- What this file does:
--   1. Fails loudly, before changing anything, if two facebook_page rows
--      already share a Page ID (listing them), or if 015 is missing.
--   2. Makes a Page ID unique: one row per Page across all businesses.
--   3. Takes Facebook connections away from the browser. Owners can no
--      longer insert or update a facebook_page row, and from the browser
--      nothing can be written as "connected" or "error". Connecting a
--      Page stays a server-side step (the service role, as it is today
--      when the team connects accounts during setup).
--   4. Narrows the browser write grants from every column to the five the
--      dashboard actually writes. access_token and access_token_ref are
--      no longer writable from the browser at all, so an owner cannot
--      point their row at another business's Vault secret.
--
-- What it keeps working: the Telegram handle save (src/components/
-- dashboard/RealDashboard.tsx upserts type telegram, status pending,
-- external_id, external_label) and the owner disconnect RPC from 015
-- (security definer, so it needs no browser write grant). The legacy
-- direct-update disconnect fallback in src/lib/data.ts is no longer
-- permitted for the browser (it writes access_token columns), which is
-- fine once 015 is applied; the guard below requires 015.
--
-- Known remaining gap, on purpose: this stops a browser from CLAIMING a
-- Page. It does not prove the person connecting a Page owns it. The
-- server-side connect step (service role) should confirm the Page with
-- Meta before it writes the row; there is no such code in this repo yet.
-- ===========================================================================

begin;

do $$
declare
  v_dupes text;
begin
  if to_regclass('public.connections') is null
     or to_regclass('public.businesses') is null then
    raise exception 'audit 018: public.connections or public.businesses is missing. Apply 000 and the numbered sequence first.';
  end if;

  if not exists (
    select 1
      from pg_proc p
      join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.proname = 'owner_disconnect_connection'
  ) then
    raise exception 'audit 018: public.owner_disconnect_connection not found. Apply 015 first; the browser disconnect fallback is removed by this file.';
  end if;

  select string_agg(external_id || ' (' || n::text || ' rows)', ', ')
    into v_dupes
    from (
      select external_id, count(*) as n
        from public.connections
       where type = 'facebook_page' and external_id is not null
       group by external_id
      having count(*) > 1
    ) d;

  if v_dupes is not null then
    raise exception 'audit 018: these facebook_page external_id values are claimed by more than one connection row: %. Decide which business owns each Page, remove or correct the others, then re-run 018.', v_dupes;
  end if;
end $$;

-- One row per Facebook Page across all businesses. Partial, so a blank
-- external_id on a disconnected row never collides, and other connection
-- types are untouched.
create unique index if not exists connections_facebook_page_external_id_key
  on public.connections (external_id)
  where type = 'facebook_page' and external_id is not null;

-- Replace the two permissive 012 owner write policies.
drop policy if exists "connections: owner may create own business connections (GT-292)" on public.connections;
drop policy if exists "connections: owner may update own business connections (GT-292)" on public.connections;
drop policy if exists "connections: owner insert non-facebook (audit 018)" on public.connections;
drop policy if exists "connections: owner update non-facebook (audit 018)" on public.connections;

create policy "connections: owner insert non-facebook (audit 018)"
  on public.connections for insert
  to authenticated
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = connections.business_id and b.owner_id = auth.uid()
    )
    and type <> 'facebook_page'
    and status in ('pending', 'disconnected')
  );

create policy "connections: owner update non-facebook (audit 018)"
  on public.connections for update
  to authenticated
  using (
    exists (
      select 1 from public.businesses b
      where b.id = connections.business_id and b.owner_id = auth.uid()
    )
    and type <> 'facebook_page'
  )
  with check (
    exists (
      select 1 from public.businesses b
      where b.id = connections.business_id and b.owner_id = auth.uid()
    )
    and type <> 'facebook_page'
    and status in ('pending', 'disconnected')
  );

-- Column-level write grants. business_id and type are included because a
-- PostgREST upsert (ON CONFLICT DO UPDATE) sets every column in the
-- payload, so the Telegram upsert needs update on the conflict columns
-- too; the policies above still pin who and what they may be.
-- The select grant from 005 and 012 is untouched.
revoke insert, update on public.connections from authenticated;
grant insert (business_id, type, status, external_id, external_label)
  on public.connections to authenticated;
grant update (business_id, type, status, external_id, external_label)
  on public.connections to authenticated;
grant select, insert, update, delete on public.connections to service_role;

commit;

-- ===========================================================================
-- Verification after applying (expect the noted results):
--   a) Policy inventory for connections must show exactly one select
--      policy (012) and the two audit 018 write policies, and no other
--      insert or update policy for authenticated or anon.
--        select policyname, roles, cmd, qual, with_check
--          from pg_policies
--         where schemaname = 'public' and tablename = 'connections'
--         order by cmd, policyname;
--   b) Column grants for authenticated on connections must be exactly
--      select (005 list), insert (5 columns), update (5 columns); no
--      access_token or access_token_ref write.
--        select privilege_type, column_name
--          from information_schema.column_privileges
--         where table_schema = 'public' and table_name = 'connections'
--           and grantee = 'authenticated'
--         order by privilege_type, column_name;
--   c) As an authenticated owner JWT: inserting or updating a
--      facebook_page row fails; saving a Telegram handle with status
--      pending works; setting any status to connected fails.
--   d) Two inserts of the same facebook_page external_id (as service
--      role) fail with a unique violation.
-- ===========================================================================

-- ===========================================================================
-- CHATSUKI - 022: owner-scoped RLS for agent_api_keys (GT-331,
-- dashboard AI Agent Access)
-- Run once in the Supabase SQL Editor, AFTER 021_agent_api_keys.sql.
-- Owner applied by hand, like every file in this folder; nothing in
-- the repo applies it automatically.
--
-- Why this exists: 021 created public.agent_api_keys as a
-- service-role-only table, and key issuing was an operator step in
-- the SQL Editor (see docs/agent-api.md). The owner then ordered
-- (Dec 6, 2026) that every client manage their own Agent API key
-- inside their own dashboard. This file opens exactly that door and
-- no other: a signed-in owner can read, create, and update the key
-- rows of a business they own, through the dashboard's "AI Agent
-- Access" section (src/lib/agentKeys.ts). Nothing here changes how
-- the Agent API itself authenticates.
--
-- How keys work with this file in place (read before applying):
-- - Keys are generated in the owner's browser by the dashboard code
--   with crypto randomness (crypto.getRandomValues; see
--   generateAgentKey in src/lib/agentKeys.ts). A key is never typed
--   by the user, chosen by hand, or derived from a word or name.
-- - Only the SHA-256 hash of the raw key is stored (key_hash, from
--   021). The dashboard hashes the key in the browser before the
--   insert and shows the raw key to the owner exactly once, at
--   creation. The list query never selects key_hash at all.
-- - Revocation is an UPDATE that stamps revoked_at. There is
--   deliberately NO delete policy and no delete grant for
--   authenticated: a revoked key's row and its audit history stay in
--   place, exactly as 021 designed.
-- - The Agent API lookup path is unaffected. api/_agentCore.ts
--   authenticates with the service role, which bypasses RLS and
--   keeps the full grant 021 gave it; it looks the key up by
--   key_hash and rejects revoked rows. These owner policies neither
--   widen nor narrow that path.
-- - agent_api_audit stays service-role only, exactly as 021 left
--   it. Owners do not read the audit log from the dashboard.
-- - anon gets nothing: no policy is created for anon and any anon
--   table privileges are revoked (021 already revoked them; the
--   revoke is re-asserted here so this file stands on its own).
--
-- The GRANTs are written out in this file on purpose: the GT-234
-- lesson is that RLS policies without table-level grants fail every
-- REST call with 42501.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Guard: fail loudly, before changing anything, if the tables or the
-- scoping columns this file assumes are not present. Same fail-loud
-- style as 012, 019, and 021.
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.agent_api_keys') is null then
    raise exception 'GT-331 022: public.agent_api_keys is missing. Apply 021_agent_api_keys.sql first, then re-run 022.';
  end if;
  if to_regclass('public.businesses') is null then
    raise exception 'GT-331 022: public.businesses is missing. Apply schema.sql first, then re-run 022.';
  end if;
  if not exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'businesses'
       and column_name = 'owner_id'
  ) then
    raise exception 'GT-331 022: public.businesses.owner_id not found. The owner scoping in this file cannot be applied; stop and check the live businesses shape against BusinessRow in src/lib/data.ts.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- agent_api_keys: owner-scoped select, insert, update, through the
-- owning business. No delete: revocation is the revoked_at update.
-- ---------------------------------------------------------------------------

alter table public.agent_api_keys enable row level security;

drop policy if exists "agent_api_keys: owner may view own business keys (GT-331)" on public.agent_api_keys;
create policy "agent_api_keys: owner may view own business keys (GT-331)"
  on public.agent_api_keys for select
  to authenticated
  using (
    business_id in (select id from public.businesses where owner_id = auth.uid())
  );

drop policy if exists "agent_api_keys: owner may create own business keys (GT-331)" on public.agent_api_keys;
create policy "agent_api_keys: owner may create own business keys (GT-331)"
  on public.agent_api_keys for insert
  to authenticated
  with check (
    business_id in (select id from public.businesses where owner_id = auth.uid())
  );

drop policy if exists "agent_api_keys: owner may update own business keys (GT-331)" on public.agent_api_keys;
create policy "agent_api_keys: owner may update own business keys (GT-331)"
  on public.agent_api_keys for update
  to authenticated
  using (
    business_id in (select id from public.businesses where owner_id = auth.uid())
  )
  with check (
    business_id in (select id from public.businesses where owner_id = auth.uid())
  );

revoke all on public.agent_api_keys from anon;
grant select, insert, update on public.agent_api_keys to authenticated;

-- ===========================================================================
-- Verification after applying (run as checks, expect the noted results):
--   a) Policy inventory: the query below must list exactly the three
--      GT-331 policies above for agent_api_keys (select, insert,
--      update; all to authenticated), and no delete policy and no
--      anon policy on the table.
--        select tablename, policyname, roles, cmd, qual, with_check
--          from pg_policies
--         where schemaname = 'public'
--           and tablename = 'agent_api_keys'
--         order by policyname;
--   b) As the anon key (REST): GET /rest/v1/agent_api_keys must stay
--      denied, exactly as before this file.
--   c) As an authenticated owner JWT: GET /rest/v1/agent_api_keys
--      returns only rows whose business_id belongs to a business the
--      user owns; inserting a key row for another owner's business
--      must fail; a DELETE on any key row must fail.
--   d) The API path is unchanged: a key created in the dashboard
--      authenticates GET /api/agent/bookings, and after the owner
--      revokes it (revoked_at stamped) the same call returns 401.
-- ===========================================================================

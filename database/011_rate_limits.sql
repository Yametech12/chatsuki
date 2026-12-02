-- ===========================================================================
-- CHATSUKI - 011: durable rate limits (GT-291, Part D item 5)
-- Run once in the Supabase SQL Editor, AFTER schema.sql and
-- 002_grants.sql. No new account and no paid service: this uses only
-- this project's own Postgres.
--
-- Why this exists: /api/chat and /api/desk throttle per IP in memory
-- (10 requests per minute), but Vercel runs many short-lived function
-- instances, so one IP spread across instances could exceed the limit
-- without any single instance noticing. This table plus the atomic
-- increment RPC below give every instance one shared counter.
--
-- How the handlers use it: after the in-memory throttle passes, the
-- handler calls public.rate_limit_hit with the service role key. A
-- true result means the shared limit is exceeded and the handler
-- answers 429. ANY failure (this migration not applied yet, a network
-- error, a timeout, a non-boolean reply) makes the handler fall OPEN
-- to the in-memory throttle alone, so applying or not applying this
-- file never takes the endpoints down. Until this file is applied,
-- behavior is exactly the GT-290 in-memory throttle.
--
-- Access rules, deliberately minimal:
-- - RLS is enabled and NO policy is created for anon or authenticated,
--   and all table privileges are revoked from them, so the public API
--   cannot read or write rate limit rows at all.
-- - The RPC is SECURITY DEFINER with search_path pinned, execute is
--   revoked from public, anon, and authenticated, and granted only to
--   service_role. The handlers already hold the service role key
--   server-side; the browser never calls this function.
-- - One row per (bucket, key): bucket is the endpoint ('chat', 'desk',
--   'desk-get'), key is the client IP. The window is a fixed window:
--   the first hit opens it, and once it is older than p_window_seconds
--   the next hit restarts the count at 1. The increment is a single
--   INSERT ... ON CONFLICT UPDATE statement, which is atomic per row,
--   so concurrent instances cannot lose increments.
-- - Rows are never deleted by this migration; a stale row is one small
--   row per (endpoint, IP) pair ever seen and is reused on the next
--   window. Pruning old rows is a future housekeeping step if the
--   table ever grows large.
-- ===========================================================================

create table if not exists public.rate_limits (
  bucket text not null,
  key text not null,
  window_start timestamptz not null default now(),
  hits integer not null default 0,
  primary key (bucket, key)
);

alter table public.rate_limits enable row level security;

-- No anon or authenticated policies: rate limits are service-role only.
revoke all on public.rate_limits from public, anon, authenticated;
grant select, insert, update, delete on public.rate_limits to service_role;

create or replace function public.rate_limit_hit(
  p_bucket text,
  p_key text,
  p_window_seconds integer,
  p_max integer
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_now timestamptz := now();
  v_hits integer;
begin
  insert into public.rate_limits as rl (bucket, key, window_start, hits)
  values (p_bucket, p_key, v_now, 1)
  on conflict (bucket, key) do update
    set window_start = case
          when rl.window_start
               <= v_now - make_interval(secs => p_window_seconds)
          then v_now
          else rl.window_start
        end,
        hits = case
          when rl.window_start
               <= v_now - make_interval(secs => p_window_seconds)
          then 1
          else rl.hits + 1
        end
  returning hits into v_hits;
  return v_hits > p_max;
end;
$$;

revoke all on function public.rate_limit_hit(text, text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.rate_limit_hit(text, text, integer, integer)
  to service_role;

-- ===========================================================================
-- Verification after applying (run as checks, expect the noted results):
--   a) As the anon key (REST): GET /rest/v1/rate_limits must stay 401
--      or 404 (RLS has no anon policy and no anon grant), and
--      POST /rest/v1/rpc/rate_limit_hit must fail (execute revoked).
--   b) As the service role key: POST /rest/v1/rpc/rate_limit_hit with
--      {"p_bucket":"check","p_key":"127.0.0.1","p_window_seconds":60,
--      "p_max":10} returns false for the first 10 calls and true on
--      the 11th.
-- ===========================================================================

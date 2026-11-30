-- ===========================================================================
-- CHATSUKI - 006: Messenger conversation history (GT-261)
-- Run once in the Supabase SQL Editor, AFTER schema.sql, 002_grants.sql,
-- 003_leads.sql, 004_lead_alert_feed.sql and 005_token_storage.sql.
--
-- STATUS: file only. This migration has NOT been applied to the live
-- database. Until it is applied, the Supabase history store in
-- api/messenger-core.ts reads empty and writes fail soft, and the
-- Messenger pipeline degrades to single-turn answers by design.
--
-- Why this exists: the Phase D Messenger engine answers each customer
-- with the thread context, capped at the last 12 messages (the same
-- cap the website widget uses). One row per message, keyed by the
-- Facebook Page ID and the customer's Page-scoped ID (PSID), so two
-- Pages and two customers never share a thread.
--
-- Access rules, deliberately minimal:
-- - service_role only. The Messenger engine runs server-side with the
--   service role key; no anon or authenticated policy is created, so
--   conversation history can never be read or written from a browser.
-- - The GRANT is written out in this file on purpose: the GT-234
--   lesson is that RLS policies without table-level grants fail every
--   REST call with 42501.
--
-- Retention note: the engine reads only the newest 12 rows per thread.
-- Pruning older rows is safe at any time and is left to a later
-- housekeeping step; nothing in this file deletes data.
-- ===========================================================================

create extension if not exists pgcrypto;

create table if not exists public.messenger_conversation_history (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  page_id text not null,
  psid text not null,
  role text not null check (role in ('user', 'model')),
  text text not null
);

create index if not exists messenger_conversation_history_thread_idx
  on public.messenger_conversation_history (page_id, psid, created_at desc);

alter table public.messenger_conversation_history enable row level security;

-- No policies for anon or authenticated: with RLS on and no policy,
-- both roles are denied. service_role bypasses RLS and keeps access
-- through the grant below.
grant select, insert, update, delete
  on public.messenger_conversation_history to service_role;

-- ===========================================================================
-- Verification after applying (run as checks, expect the noted results):
--   a) As the anon key (REST): GET /rest/v1/messenger_conversation_history
--      must stay 401 or return a permission error.
--   b) As an authenticated owner JWT: the same GET must also fail; the
--      history is server-side only.
--   c) As the service role key: insert one user row and one model row
--      for a test page_id and psid, then select them back ordered by
--      created_at desc; both rows must come back.
-- ===========================================================================

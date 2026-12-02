-- ===========================================================================
-- CHATSUKI - 007: bookings table (GT-291, Part D desk booking capture)
-- Run once in the Supabase SQL Editor, AFTER schema.sql and 002_grants.sql.
--
-- Why this exists: the public desk page (public/desk.html) now captures a
-- structured booking request (name, contact, service, preferred date and
-- time) and POST /api/desk writes one row per request with the service
-- role. Until now the booking had nowhere durable to land.
--
-- This file also documents the bookings schema itself. The table's
-- original creating migration lived in schema.sql, which is not in this
-- repo, so until now the shape existed only as the BookingRow type in
-- src/lib/data.ts. The columns below match that type exactly, so running
-- this file on a database where bookings already exists is a no-op for
-- the shape, and on a database where it does not, it creates the table
-- the code already expects.
--
-- The status check includes 'draft' on purpose: the Messenger writer in
-- api/messenger-core.ts inserts bookings with status 'draft' and its
-- comment says that writer waits on a schema step. This file is that
-- schema step for the status set. The full allowed set is: draft,
-- pending, confirmed, follow_up, cancelled, no_show, completed.
--
-- Access rules, deliberately minimal:
-- - RLS is enabled and NO policy is created for anon or authenticated,
--   so the public API cannot read, insert, update, or delete bookings
--   at all. Every desk booking write and every owner-side read runs
--   server-side with the service role.
-- - The GRANT is written out in this file on purpose: the GT-234 lesson
--   is that RLS policies without table-level grants fail every REST call
--   with 42501.
-- ===========================================================================

create extension if not exists pgcrypto;

create table if not exists public.bookings (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  price_sheet_item_id uuid,
  service_name text not null,
  customer_name text,
  customer_mobile text,
  scheduled_for timestamptz,
  status text not null default 'pending'
    check (status in ('draft', 'pending', 'confirmed', 'follow_up', 'cancelled', 'no_show', 'completed')),
  source text not null default 'desk',
  messenger_psid text,
  calendar_event_id text,
  sheet_row_ref text,
  telegram_alert_sent_at timestamptz,
  reminder_sent_at timestamptz,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.bookings enable row level security;

-- No anon or authenticated policies: bookings are service-role only.

-- Table-level grants (see the header: policies alone are not enough).
grant select, insert, update, delete on public.bookings to service_role;

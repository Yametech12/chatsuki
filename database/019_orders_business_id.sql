-- ===========================================================================
-- CHATSUKI - 019: orders.business_id (GT-316, external audit fix pass)
-- Run once in the Supabase SQL Editor, AFTER 018_connections_integrity.sql
-- (and therefore after the full earlier sequence through 017). Owner
-- applied by hand, like every file in this folder; nothing in the repo
-- applies it automatically.
--
-- STATUS: draft prepared by GT-316. Until the owner applies this file,
-- the live orders table has no business_id column, and /api/pilot
-- behaves exactly as it did before GT-316 (see the fallback note
-- below). Applying it changes no existing row and no existing policy.
--
-- Why this exists: /api/pilot (the authenticated pilot confirmation
-- write) links each confirmation to an order row, but the orders
-- table created in 008 has no business_id column, so the endpoint's
-- idempotency check could only key on the owner. An owner with two
-- businesses who confirmed the second business was handed the FIRST
-- business's open order back, and the second business's confirmation
-- was silently treated as a repeat of the first. The GT-316 code
-- keys the check (and the insert) on business_id; this column is
-- what it keys on.
--
-- What changes, and only this:
-- - public.orders gains business_id: a NULLABLE uuid referencing
--   public.businesses(id). Nullable because the public site intake
--   orders (source "site-order-intake", database/008) are placed by
--   visitors who have no business row; those rows keep business_id
--   NULL forever, and only /api/pilot writes ever set it. The
--   reference style matches the rest of the schema (000: connections,
--   price_sheet_items, and subscriptions all reference businesses(id)
--   with ON DELETE CASCADE), so deleting a business deletes its
--   pilot-confirmation orders with it, the same as its other owned
--   rows.
-- - One index on (business_id, status): the /api/pilot dedupe reads
--   open orders (status "new") for one business, and the operator
--   pipeline filters orders by status.
--
-- What this file deliberately does NOT do:
-- - It does NOT backfill business_id on existing orders. Pre-column
--   /api/pilot orders keep business_id NULL, and the endpoint treats
--   an open NULL-business_id order owned by the caller as that
--   caller's legacy open order, so old rows stay idempotent.
-- - It does NOT touch any RLS policy or grant. /api/pilot writes with
--   the service role and bypasses RLS as before; anon and
--   authenticated access to orders stays exactly as 008, 013, 015,
--   and 017 set it (in particular, the anon insert policies in 013
--   and 017 never name business_id, and a public intake insert
--   simply leaves it NULL).
--
-- Code fallback (why applying late is safe): api/pilot.ts detects
-- the missing-column error (PostgREST PGRST204, Postgres 42703) on
-- the business-scoped dedupe and on the insert, and falls back to
-- the pre-column owner-keyed behavior. Deploying the GT-316 code
-- before or after this file is therefore safe in both orders; the
-- cross-business fix only becomes active once this file has run.
-- ===========================================================================

-- ---------------------------------------------------------------------------
-- Guard: fail loudly, before changing anything, if the tables this
-- file assumes are not present. Same fail-loud style as 012.
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regclass('public.orders') is null then
    raise exception 'GT-316 019: public.orders is missing. Apply 008_orders.sql first, then re-run 019.';
  end if;
  if to_regclass('public.businesses') is null then
    raise exception 'GT-316 019: public.businesses is missing. The business_id reference cannot be created; apply schema.sql first, then re-run 019.';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- The column and the index. Both are IF NOT EXISTS so a re-run of
-- this file is a no-op, matching the idempotent style of the earlier
-- migrations.
-- ---------------------------------------------------------------------------

alter table public.orders
  add column if not exists business_id uuid
    references public.businesses(id) on delete cascade;

create index if not exists orders_business_status_idx
  on public.orders (business_id, status);

-- ===========================================================================
-- Verification after applying (run as checks, expect the noted results):
--   a) The column exists and is nullable:
--        select column_name, data_type, is_nullable
--          from information_schema.columns
--         where table_schema = 'public' and table_name = 'orders'
--           and column_name = 'business_id';
--      Expect one row: uuid, YES.
--   b) The foreign key points at businesses(id):
--        select constraint_name
--          from information_schema.referential_constraints
--         where constraint_schema = 'public'
--           and constraint_name like 'orders_business_id%';
--      Expect one row (the auto-named orders_business_id_fkey).
--   c) The index exists:
--        select indexname from pg_indexes
--         where schemaname = 'public' and tablename = 'orders'
--           and indexname = 'orders_business_status_idx';
--      Expect one row.
--   d) As the service role key (REST): POST /rest/v1/orders with a
--      business_id set to a real business id succeeds, and
--      GET /rest/v1/orders?business_id=eq.<that id>&status=eq.new
--      returns it. As the anon key, the same GET must stay denied
--      exactly as before this file (no grant or policy changed).
-- ===========================================================================

-- ===========================================================================
-- CHATSUKI - 014: pilot confirmation persistence (GT-302)
-- Run once in the Supabase SQL Editor, AFTER schema.sql and
-- 012_owner_scoped_rls.sql.
--
-- Why this exists: confirming the pilot in the dashboard used to set
-- local React state only. Nothing was written anywhere, so a page
-- refresh silently un-confirmed the pilot and the team had no record
-- of the confirmation at all. This migration adds the one column the
-- confirmation needs, on the table that already owns the business:
--
-- - pilot_confirmed_at: when the owner confirmed the pilot (or the
--   regular setup) in the dashboard. NULL means never confirmed. The
--   client writes the current timestamp on confirm and reads the
--   column back on load, so a refresh keeps the confirmed state.
--
-- Access rules: none change here. 012 already owner-scopes
-- public.businesses (a signed-in user reads, creates, and updates
-- only their own rows) and already grants update to authenticated, so
-- the confirm write rides the existing owner update policy. No new
-- policy and no new grant are created by this file.
-- ===========================================================================

do $$
begin
  if to_regclass('public.businesses') is null then
    raise exception 'GT-302 014: public.businesses is missing. Apply schema.sql first, then re-run 014.';
  end if;
end $$;

alter table public.businesses
  add column if not exists pilot_confirmed_at timestamptz;

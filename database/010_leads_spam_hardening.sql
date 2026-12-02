-- ===========================================================================
-- CHATSUKI - 010: leads spam-insert hardening (GT-291)
-- Run once in the Supabase SQL Editor, AFTER 003_leads.sql.
--
-- Why this exists: 003_leads.sql opened the leads table to anonymous
-- inserts with a with check (true) policy, so any payload that reached
-- the REST endpoint landed as a lead row. GT-290 reviewed that policy
-- and rated the residual spam-insert risk Moderate. The owner has now
-- ordered the least-breaking hardening: keep the same policy name, the
-- same insert-only access, and the same grants, but validate the
-- payload inside the policy itself.
--
-- What changes: an anon insert is now accepted only when every field
-- is null or within the limits the real lead flow can produce:
-- - name at most 120 characters
-- - mobile at most 32 characters, 7 to 32 characters long, digits and
--   phone punctuation only (plus, parentheses, space, dot, hyphen)
-- - business_type at most 120 characters
-- - schedule at most 160 characters
-- - language null, 'en', or 'tl'
-- - source exactly 'site-widget'
-- Oversized or malformed payloads are rejected by RLS instead of
-- landing as rows. No column constraint changes and no grant changes:
-- the table shape and who may do what stay exactly as 003 set them.
--
-- Why legitimate leads are unaffected: the widget caps and cleans
-- first, in the companion change to src/lib/leadDelivery.ts
-- (buildLeadRow truncates the text fields to these same caps and
-- strips mobile down to the allowed characters before insert), so a
-- real lead never bounces off this policy. Well-formed junk that
-- mimics a real lead can still pass; this change removes the
-- oversized and malformed bulk, it is not a captcha or a rate limit.
-- ===========================================================================

-- anon: insert only, now with a validating check. The policy keeps the
-- 003 name so dashboards and notes that refer to it stay accurate.
drop policy if exists "leads: anyone may submit a lead" on public.leads;
create policy "leads: anyone may submit a lead"
  on public.leads for insert
  to anon
  with check (
    (name is null or char_length(name) <= 120)
    and (
      mobile is null
      or (
        char_length(mobile) <= 32
        and mobile ~ '^[0-9+() .-]{7,32}$'
      )
    )
    and (business_type is null or char_length(business_type) <= 120)
    and (schedule is null or char_length(schedule) <= 160)
    and (language is null or language in ('en', 'tl'))
    and source = 'site-widget'
  );

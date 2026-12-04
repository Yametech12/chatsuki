import type { SiteLanguage } from '../i18n/copy';
import type { LeadData } from '../utils/siteBot';

/*
  GT-317: the shared client is no longer imported at module load.
  deliverLead resolves it with a dynamic import only when a caller
  actually delivers a lead without passing a client, so the widget
  chunk (and the landing behind it) ships without supabase-js until
  a lead is really submitted.
*/

/*
  GT-236 (conversion Fix 1): the widget lead flow's real terminus. When the
  visitor completes the lead steps, the lead is inserted into the Supabase
  leads table (database/003_leads.sql) through the shared supabase-js
  client, using the anon key and the table's insert-only RLS policy.

  The outcome is reported, never assumed: 'sent' only when the insert
  actually succeeds, 'not-sent' when Supabase is unconfigured, the insert
  returns an error, or the request itself fails. The widget summary copy
  is chosen from this outcome, so the site only claims a lead was sent
  when it truly was.
*/

export type LeadDeliveryOutcome = 'sent' | 'not-sent';

/*
  GT-302: the setup order is offered only after a lead that actually
  reached the team. A 'not-sent' outcome (Supabase unconfigured, insert
  error, request failure) ends the widget flow with the lead summary
  alone, so a visitor is never asked to order on top of a lead the team
  never received. The ChatWidget branches on this helper.
*/
export function canOfferOrder(delivery: LeadDeliveryOutcome): boolean {
  return delivery === 'sent';
}

export interface LeadRow {
  name: string | null;
  mobile: string | null;
  business_type: string | null;
  schedule: string | null;
  language: SiteLanguage;
  source: string;
}

/*
  The slice of the Supabase client this module needs. The real client
  satisfies it structurally (its insert returns a thenable resolving to
  an object with an error field), and tests inject a fake with the same
  shape.
*/
export interface LeadInsertClient {
  from: (table: string) => {
    insert: (row: LeadRow) => PromiseLike<{ error: unknown }>;
  };
}

/*
  GT-291 spam hardening: buildLeadRow caps and cleans each field to the
  limits the hardened leads insert policy enforces
  (database/010_leads_spam_hardening.sql), so a legitimate lead never
  bounces off the policy. Text fields are truncated to their caps;
  mobile is stripped to digits and phone punctuation, truncated to 32
  characters, and sent as null when what remains is shorter than the
  7 characters a dialable number needs.
*/
const NAME_MAX = 120;
const BUSINESS_TYPE_MAX = 120;
const SCHEDULE_MAX = 160;
const MOBILE_MAX = 32;
const MOBILE_MIN = 7;

function capText(value: string | undefined, max: number): string | null {
  return value == null ? null : value.slice(0, max);
}

function cleanMobile(value: string | undefined): string | null {
  if (value == null) {
    return null;
  }
  const cleaned = value.replace(/[^0-9+() .-]/g, '').slice(0, MOBILE_MAX);
  return cleaned.length < MOBILE_MIN ? null : cleaned;
}

export function buildLeadRow(lead: LeadData, language: SiteLanguage): LeadRow {
  return {
    name: capText(lead.name, NAME_MAX),
    mobile: cleanMobile(lead.mobile),
    business_type: capText(lead.businessType, BUSINESS_TYPE_MAX),
    schedule: capText(lead.schedule, SCHEDULE_MAX),
    language,
    source: 'site-widget',
  };
}

export async function deliverLead(
  lead: LeadData,
  language: SiteLanguage,
  client?: LeadInsertClient | null,
): Promise<LeadDeliveryOutcome> {
  const resolved =
    client === undefined
      ? (await import('./supabaseClient')).supabaseClient
      : client;
  if (!resolved) {
    return 'not-sent';
  }
  try {
    const { error } = await resolved.from('leads').insert(buildLeadRow(lead, language));
    return error ? 'not-sent' : 'sent';
  } catch {
    return 'not-sent';
  }
}

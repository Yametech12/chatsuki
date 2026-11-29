import type { SiteLanguage } from '../i18n/copy';
import type { LeadData } from '../utils/siteBot';
import { supabaseClient } from './supabaseClient';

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

export function buildLeadRow(lead: LeadData, language: SiteLanguage): LeadRow {
  return {
    name: lead.name ?? null,
    mobile: lead.mobile ?? null,
    business_type: lead.businessType ?? null,
    schedule: lead.schedule ?? null,
    language,
    source: 'site-widget',
  };
}

export async function deliverLead(
  lead: LeadData,
  language: SiteLanguage,
  client: LeadInsertClient | null = supabaseClient,
): Promise<LeadDeliveryOutcome> {
  if (!client) {
    return 'not-sent';
  }
  try {
    const { error } = await client.from('leads').insert(buildLeadRow(lead, language));
    return error ? 'not-sent' : 'sent';
  } catch {
    return 'not-sent';
  }
}

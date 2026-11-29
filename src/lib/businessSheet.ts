import type { SupabaseClient } from '@supabase/supabase-js';
import {
  getOwnBusiness,
  listActivePriceItems,
  mapPriceSheetItemRowToDemoItem,
  type BusinessRow,
} from './data';
import { isSupabaseConfigured } from './supabaseClient';
import { decideSheetSource } from './dashboardModel';
import type { PriceSheetItem } from '../utils/demoBot';

/*
  GT-234 Phase C: the single source price sheet loader. When a real
  session and business exist, the landing demo and the site bot read the
  owner's active Supabase price sheet through here. Any gap in the chain
  (unconfigured, signed out, no business, load error, empty sheet)
  resolves to null, and callers keep the local sheet untouched.
*/

export interface BusinessSheet {
  business: BusinessRow;
  items: PriceSheetItem[];
}

export async function loadBusinessSheet(
  client: SupabaseClient,
  userId: string,
): Promise<BusinessSheet | null> {
  const business = await getOwnBusiness(client, userId);
  if (!business) return null;
  const rows = await listActivePriceItems(client, business.id);
  return { business, items: rows.map(mapPriceSheetItemRowToDemoItem) };
}

export async function resolveBusinessSheet(
  client: SupabaseClient | null,
  userId: string | null,
): Promise<PriceSheetItem[] | null> {
  if (!client || !userId) return null;
  let sheet: BusinessSheet | null = null;
  let loadFailed = false;
  try {
    sheet = await loadBusinessSheet(client, userId);
  } catch {
    loadFailed = true;
  }
  const source = decideSheetSource({
    configured: isSupabaseConfigured,
    hasSession: Boolean(userId),
    hasBusiness: Boolean(sheet?.business),
    loadFailed,
    itemCount: sheet?.items.length ?? 0,
  });
  return source === 'supabase' && sheet ? sheet.items : null;
}

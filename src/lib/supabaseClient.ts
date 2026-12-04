import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { supabaseConfig } from './supabaseConfig';

/*
  GT-317: the configuration exports moved to supabaseConfig.ts (no
  client library import) so the landing entry can check the config
  and the stored-session gate without shipping supabase-js. They are
  re-exported here so every existing importer keeps working.
*/
export {
  detectSupabaseConfig,
  isSupabaseConfiguredFromEnv,
  supabaseConfig,
  isSupabaseConfigured,
  type SupabaseConfig,
  type SupabaseEnvLike,
} from './supabaseConfig';

export const supabaseClient: SupabaseClient | null = supabaseConfig.isConfigured
  ? createClient(supabaseConfig.url, supabaseConfig.anonKey)
  : null;

export const supabase = supabaseClient;

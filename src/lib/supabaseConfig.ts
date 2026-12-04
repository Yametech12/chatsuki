/*
  GT-317: the Supabase configuration half of the old supabaseClient
  module, split out so the landing entry can read the configuration
  without importing @supabase/supabase-js. Nothing in this file pulls
  the client library: it only inspects the build-time env. The client
  itself lives in supabaseClient.ts, which re-exports everything here
  for the existing importers, and is loaded lazily by the entry.
*/

export interface SupabaseEnvLike {
  VITE_SUPABASE_URL?: string | undefined;
  VITE_SUPABASE_ANON_KEY?: string | undefined;
  [key: string]: string | undefined;
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
  isConfigured: boolean;
}

function clean(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function detectSupabaseConfig(env: SupabaseEnvLike): SupabaseConfig {
  const url = clean(env?.VITE_SUPABASE_URL);
  const anonKey = clean(env?.VITE_SUPABASE_ANON_KEY);
  return {
    url,
    anonKey,
    isConfigured: url.length > 0 && anonKey.length > 0,
  };
}

export function isSupabaseConfiguredFromEnv(env: SupabaseEnvLike): boolean {
  return detectSupabaseConfig(env).isConfigured;
}

const runtimeEnv: SupabaseEnvLike =
  typeof import.meta !== 'undefined' && import.meta.env
    ? (import.meta.env as SupabaseEnvLike)
    : {};

const runtimeConfig = detectSupabaseConfig(runtimeEnv);

export const supabaseConfig: SupabaseConfig = runtimeConfig;

export const isSupabaseConfigured: boolean = runtimeConfig.isConfigured;

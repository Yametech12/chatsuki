import { createClient, type SupabaseClient } from '@supabase/supabase-js';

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

export const supabaseClient: SupabaseClient | null = runtimeConfig.isConfigured
  ? createClient(runtimeConfig.url, runtimeConfig.anonKey)
  : null;

export const supabase = supabaseClient;

import test from 'node:test';
import assert from 'node:assert/strict';
import { detectSupabaseConfig, isSupabaseConfiguredFromEnv } from './supabaseClient';

test('detectSupabaseConfig is configured when both vars are present', () => {
  const config = detectSupabaseConfig({
    VITE_SUPABASE_URL: 'https://example.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'anon-placeholder',
  });
  assert.equal(config.isConfigured, true);
  assert.equal(config.url, 'https://example.supabase.co');
  assert.equal(config.anonKey, 'anon-placeholder');
  assert.equal(
    isSupabaseConfiguredFromEnv({
      VITE_SUPABASE_URL: 'https://example.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'anon-placeholder',
    }),
    true,
  );
});

test('detectSupabaseConfig is not configured when a var is missing', () => {
  assert.equal(detectSupabaseConfig({}).isConfigured, false);
  assert.equal(
    detectSupabaseConfig({ VITE_SUPABASE_URL: 'https://example.supabase.co' }).isConfigured,
    false,
  );
  assert.equal(detectSupabaseConfig({ VITE_SUPABASE_ANON_KEY: 'anon-placeholder' }).isConfigured, false);
});

test('detectSupabaseConfig is not configured when a var is empty or blank', () => {
  assert.equal(
    detectSupabaseConfig({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: 'x' }).isConfigured,
    false,
  );
  assert.equal(
    detectSupabaseConfig({ VITE_SUPABASE_URL: 'https://example.supabase.co', VITE_SUPABASE_ANON_KEY: '   ' })
      .isConfigured,
    false,
  );
});

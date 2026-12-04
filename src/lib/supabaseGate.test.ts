import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hasStoredSupabaseSession,
  hasSupabaseAuthReturn,
  shouldLoadSupabaseSession,
  type StorageLike,
} from './supabaseGate';

/*
  GT-317: the lazy-Supabase gate. The entry ships supabase-js only
  when a stored session or an auth return makes a session possible;
  these tests pin the key shapes supabase-js persists under and the
  URL shapes of an OAuth return, so a future storage-format drift
  fails loudly here instead of silently signing owners out.
*/

function fakeStorage(entries: Record<string, string>): StorageLike {
  const keys = Object.keys(entries);
  return {
    length: keys.length,
    key: (index: number) => keys[index] ?? null,
    getItem: (key: string) => entries[key] ?? null,
  };
}

test('gate stays shut for a first-time visitor with empty storage', () => {
  assert.equal(hasStoredSupabaseSession(fakeStorage({})), false);
  assert.equal(hasStoredSupabaseSession(null), false);
  assert.equal(hasStoredSupabaseSession(undefined), false);
  assert.equal(
    shouldLoadSupabaseSession(fakeStorage({}), { search: '', hash: '' }),
    false,
  );
});

test('gate opens for a stored supabase-js auth token', () => {
  const storage = fakeStorage({
    'sb-abcdefgh-auth-token': '{"access_token":"x","refresh_token":"y"}',
  });
  assert.equal(hasStoredSupabaseSession(storage), true);
  assert.equal(shouldLoadSupabaseSession(storage, { search: '', hash: '' }), true);
});

test('gate opens for chunked auth token keys', () => {
  const storage = fakeStorage({ 'sb-abcdefgh-auth-token.0': '{"access_token":"x"' });
  assert.equal(hasStoredSupabaseSession(storage), true);
});

test('gate opens while a PKCE login is in flight (code verifier stored)', () => {
  const storage = fakeStorage({ 'sb-abcdefgh-auth-token-code-verifier': 'verifier' });
  assert.equal(hasStoredSupabaseSession(storage), true);
});

test('an empty token value does not open the gate', () => {
  const storage = fakeStorage({ 'sb-abcdefgh-auth-token': '' });
  assert.equal(hasStoredSupabaseSession(storage), false);
});

test('unrelated storage keys never open the gate', () => {
  const storage = fakeStorage({
    chatsuki_greeting_seen: '1',
    'sb-abcdefgh-auth-token-code-verifierx': 'nope',
    'other-auth-token': 'nope',
  });
  assert.equal(hasStoredSupabaseSession(storage), false);
});

test('gate opens (fails safe) when storage throws', () => {
  const storage: StorageLike = {
    length: 1,
    key: () => {
      throw new Error('denied');
    },
    getItem: () => null,
  };
  assert.equal(hasStoredSupabaseSession(storage), true);
});

test('auth return in the query (PKCE code or error) opens the gate', () => {
  assert.equal(hasSupabaseAuthReturn({ search: '?code=abc123', hash: '' }), true);
  assert.equal(
    hasSupabaseAuthReturn({ search: '?error=access_denied&error_code=otp_expired', hash: '' }),
    true,
  );
  assert.equal(
    shouldLoadSupabaseSession(fakeStorage({}), { search: '?code=abc123', hash: '' }),
    true,
  );
});

test('auth return in the hash (implicit token or error) opens the gate', () => {
  assert.equal(
    hasSupabaseAuthReturn({ search: '', hash: '#access_token=tok&token_type=bearer' }),
    true,
  );
  assert.equal(
    hasSupabaseAuthReturn({ search: '', hash: '#error=access_denied' }),
    true,
  );
});

test('ordinary landing URLs keep the gate shut', () => {
  assert.equal(hasSupabaseAuthReturn({ search: '', hash: '' }), false);
  assert.equal(hasSupabaseAuthReturn({ search: '?plan=pilot', hash: '#pricing' }), false);
  assert.equal(hasSupabaseAuthReturn(null), false);
});

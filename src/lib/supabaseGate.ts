/*
  GT-317: the stored-session gate for lazy Supabase loading.

  supabase-js persists its session in Web Storage under a key shaped
  like "sb-<project-ref>-auth-token" (large sessions may be split
  into "<key>.0", "<key>.1", ... chunk keys, and a PKCE login in
  flight parks a "<key>-code-verifier" beside it). Reading those key
  names needs no client library, so the landing entry can decide
  whether a session check could possibly find anything before it
  pays the download for @supabase/supabase-js:

  - No stored token and no auth return in the URL: there is no
    session to restore, so the entry renders the signed-out landing
    and never loads the client.
  - A stored token, a PKCE code verifier, or an auth return in the
    URL (an OAuth code or error in the query, or an implicit-flow
    access_token / error in the hash): the entry loads the client
    lazily and runs the exact session check it always ran.

  The gate only ever looks at key NAMES and URL parameters, never at
  token values, and it never treats a stored token as proof of a
  session: the real check still runs through supabase-js whenever
  the gate opens.
*/

export interface StorageLike {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
}

export interface LocationLike {
  search?: string;
  hash?: string;
}

const AUTH_TOKEN_KEY = /^sb-.+-auth-token(?:\.\d+)?$/;
const CODE_VERIFIER_KEY = /^sb-.+-auth-token-code-verifier$/;

export function hasStoredSupabaseSession(
  storage: StorageLike | null | undefined,
): boolean {
  if (!storage) return false;
  try {
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (!key) continue;
      if (CODE_VERIFIER_KEY.test(key)) return true;
      if (AUTH_TOKEN_KEY.test(key)) {
        const value = storage.getItem(key);
        if (typeof value === 'string' && value.length > 0) return true;
      }
    }
  } catch {
    /* Storage can throw in restricted contexts; a gate that cannot
       read storage must open, so the session check runs as before. */
    return true;
  }
  return false;
}

export function hasSupabaseAuthReturn(
  location: LocationLike | null | undefined,
): boolean {
  if (!location) return false;
  const search = typeof location.search === 'string' ? location.search : '';
  const searchParams = new URLSearchParams(search);
  if (searchParams.has('code') || searchParams.has('error')) return true;
  const hash =
    typeof location.hash === 'string' && location.hash.startsWith('#')
      ? location.hash.slice(1)
      : typeof location.hash === 'string'
        ? location.hash
        : '';
  if (!hash) return false;
  const params = new URLSearchParams(hash);
  return params.has('access_token') || params.has('error');
}

/*
  The one gate the entry consults: load the client and run the
  session check only when a stored session or an in-flight auth
  return makes a session possible.
*/
export function shouldLoadSupabaseSession(
  storage: StorageLike | null | undefined,
  location: LocationLike | null | undefined,
): boolean {
  return hasStoredSupabaseSession(storage) || hasSupabaseAuthReturn(location);
}

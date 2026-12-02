import type { AuthChangeEvent, Session, Subscription } from '@supabase/supabase-js';
import { supabaseClient, supabaseConfig } from './supabaseClient';

function notConfiguredError() {
  return new Error('Supabase is not configured');
}

/* GT-289 (L6): the sessionStorage key that carries ONLY the plan the
   visitor picked on a pricing card across the Google redirect, so
   the dashboard can reflect that setup on return. It never holds any
   session, token, or auth data. */
export const LOGIN_INTENT_KEY = 'chatsuki_login_intent';

export async function signInWithGoogle() {
  if (!supabaseClient) {
    return { data: null, error: notConfiguredError() };
  }
  const redirectTo =
    typeof window !== 'undefined' && window.location ? window.location.origin : undefined;
  return supabaseClient.auth.signInWithOAuth({
    provider: 'google',
    options: redirectTo ? { redirectTo } : undefined,
  });
}

export async function signOutSupabase() {
  if (!supabaseClient) {
    return { error: null };
  }
  return supabaseClient.auth.signOut();
}

export async function getSession(): Promise<Session | null> {
  if (!supabaseClient) return null;
  const { data, error } = await supabaseClient.auth.getSession();
  if (error) return null;
  return data.session ?? null;
}

/*
  GT-245: asks the Supabase Auth server (public settings endpoint, anon
  key) whether the Google provider is enabled, so the login page can say
  so honestly instead of sending the visitor into a raw OAuth error.
  Only a definitive "google: false" answer returns false; any probe
  failure returns true and the normal sign-in flow (and its own error
  surfacing) decides.
*/
export async function isGoogleSignInEnabled(): Promise<boolean> {
  if (!supabaseConfig.url || !supabaseConfig.anonKey) return true;
  try {
    const res = await fetch(`${supabaseConfig.url}/auth/v1/settings`, {
      headers: { apikey: supabaseConfig.anonKey },
    });
    if (!res.ok) return true;
    const data = (await res.json()) as { external?: { google?: unknown } } | null;
    return data?.external?.google === true;
  } catch {
    return true;
  }
}

export function onSessionChange(
  callback: (event: AuthChangeEvent, session: Session | null) => void,
): { subscription: Subscription | null; unsubscribe: () => void } {
  if (!supabaseClient) {
    return { subscription: null, unsubscribe: () => undefined };
  }
  const { data } = supabaseClient.auth.onAuthStateChange(callback);
  return {
    subscription: data.subscription,
    unsubscribe: () => data.subscription.unsubscribe(),
  };
}

export const onAuthStateChange = onSessionChange;

import type { AuthChangeEvent, Session, Subscription } from '@supabase/supabase-js';
import { supabaseClient } from './supabaseClient';

function notConfiguredError() {
  return new Error('Supabase is not configured');
}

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

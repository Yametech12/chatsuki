import test from 'node:test';
import assert from 'node:assert/strict';
import type { Session } from '@supabase/supabase-js';
import { dashboardGate, nextAuthPhase } from './authGuard';

const session = {
  user: { id: 'user-1', email: 'owner@example.com' },
} as unknown as Session;

test('GT-288: while the session check is unresolved the dashboard gate stays on loading', () => {
  assert.equal(dashboardGate('loading'), 'loading');
});

test('GT-288: a resolved check with no session resolves to signed out and the login gate', () => {
  assert.equal(nextAuthPhase('loading', 'SESSION_CHECK', null), 'signed-out');
  assert.equal(nextAuthPhase('loading', 'INITIAL_SESSION', null), 'signed-out');
  assert.equal(dashboardGate('signed-out'), 'login');
});

test('GT-288: a session from any signal signs in and opens the dashboard gate', () => {
  assert.equal(nextAuthPhase('loading', 'SESSION_CHECK', session), 'signed-in');
  assert.equal(nextAuthPhase('loading', 'INITIAL_SESSION', session), 'signed-in');
  assert.equal(nextAuthPhase('signed-out', 'SIGNED_IN', session), 'signed-in');
  assert.equal(dashboardGate('signed-in'), 'dashboard');
});

test('GT-288: a transient null after sign-in never bounces an established session', () => {
  // The reported bounce: a null initial-session or check signal
  // landing after a session was already established used to flip
  // the old boolean guard straight to the login page.
  assert.equal(nextAuthPhase('signed-in', 'INITIAL_SESSION', null), 'signed-in');
  assert.equal(nextAuthPhase('signed-in', 'SESSION_CHECK', null), 'signed-in');
  assert.equal(nextAuthPhase('signed-in', 'TOKEN_REFRESHED', null), 'signed-in');
  assert.equal(
    dashboardGate(nextAuthPhase('signed-in', 'INITIAL_SESSION', null)),
    'dashboard',
  );
});

test('GT-288: SIGNED_OUT is the signal that ends an established session', () => {
  assert.equal(nextAuthPhase('signed-in', 'SIGNED_OUT', null), 'signed-out');
  assert.equal(
    dashboardGate(nextAuthPhase('signed-in', 'SIGNED_OUT', null)),
    'login',
  );
});

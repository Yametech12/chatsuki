import test from 'node:test';
import assert from 'node:assert/strict';
import type { Session } from '@supabase/supabase-js';
import { dashboardGate, nextAuthPhase, sessionCheckApplies } from './authGuard';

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

test('GT-292: a session check applies only when no sign-out moved its epoch', () => {
  // No SIGNED_OUT landed while the check was in flight: the epoch
  // captured at check start still matches, so the result applies.
  assert.equal(sessionCheckApplies(0, 0), true);
  assert.equal(sessionCheckApplies(3, 3), true);
});

test('GT-292: a stale session check is dropped after a sign-out moved the epoch', () => {
  // The reverse race: SIGNED_OUT increments the epoch while the
  // initial getSession() promise is in flight, so the promise that
  // later resolves with the pre-sign-out session must not apply.
  assert.equal(sessionCheckApplies(0, 1), false);
  assert.equal(sessionCheckApplies(1, 2), false);
  // Pin why the drop matters: without it, nextAuthPhase would treat
  // the stale session as signed in even from the signed-out phase.
  assert.equal(nextAuthPhase('signed-out', 'SESSION_CHECK', session), 'signed-in');
  // With the drop, the signed-out phase the SIGNED_OUT event set is
  // the final state, and the gate stays on login.
  assert.equal(dashboardGate('signed-out'), 'login');
});

test('GT-292: the landing hold uses the same loading gate as the dashboard', () => {
  // A returning signed-in user starts on the landing view while the
  // phase is still loading. App now holds that view on the loading
  // fallback whenever dashboardGate reports loading, so the public
  // landing never renders before the session check settles.
  assert.equal(dashboardGate('loading'), 'loading');
  assert.equal(dashboardGate('signed-out'), 'login');
  assert.equal(dashboardGate('signed-in'), 'dashboard');
});

test('GT-288: SIGNED_OUT is the signal that ends an established session', () => {
  assert.equal(nextAuthPhase('signed-in', 'SIGNED_OUT', null), 'signed-out');
  assert.equal(
    dashboardGate(nextAuthPhase('signed-in', 'SIGNED_OUT', null)),
    'login',
  );
});

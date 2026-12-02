import type { AuthChangeEvent, Session } from '@supabase/supabase-js';

/*
  GT-288: the dashboard route guard's decision logic, kept pure so
  the suite can pin it. The defect it fixes: App used to treat any
  auth callback carrying a null session as a definitive sign-out,
  including a null delivered while the initial session check was
  still resolving. The bundled auth library delivers INITIAL_SESSION
  with a null session when session recovery hits an error (see
  _emitInitialSession in @supabase/auth-js), and a transient null
  like that is indistinguishable from a real sign-out in the old
  code. With the dashboard open, one such callback flipped the
  signed-in state off and the route guard swapped the dashboard for
  the login page: the bounce the owner reported.

  Rules:
  - A session, from any signal, means signed in.
  - SIGNED_OUT is the only event that ends an established session.
  - The initial checks (the getSession resolution, reported here as
    SESSION_CHECK, and INITIAL_SESSION) resolve the loading phase:
    a null there means signed out only when no session has been
    established yet, so a late or transient null never bounces an
    established session.
  - Any other null event leaves the phase untouched.
*/

export type AuthPhase = 'loading' | 'signed-in' | 'signed-out';

export type SessionSignal = AuthChangeEvent | 'SESSION_CHECK';

export function nextAuthPhase(
  current: AuthPhase,
  signal: SessionSignal,
  session: Session | null,
): AuthPhase {
  if (session) return 'signed-in';
  if (signal === 'SIGNED_OUT') return 'signed-out';
  if (signal === 'SESSION_CHECK' || signal === 'INITIAL_SESSION') {
    return current === 'signed-in' ? 'signed-in' : 'signed-out';
  }
  return current;
}

/*
  GT-292: session check sequencing. getSession() and the auth state
  subscription start concurrently, so a SIGNED_OUT event can land
  while the initial getSession() promise is still in flight. That
  promise then resolves with the pre-sign-out session, and because
  nextAuthPhase treats any session as signed in, the stale result
  would flip the phase back to signed-in after the sign-out.

  The guard is an epoch: App increments a counter on every
  SIGNED_OUT, captures its value when the session check starts, and
  applies the SESSION_CHECK result only when the epoch has not
  moved. A moved epoch means a sign-out happened after the check
  started, so the result is stale and is dropped entirely.
*/
export function sessionCheckApplies(capturedEpoch: number, currentEpoch: number): boolean {
  return capturedEpoch === currentEpoch;
}

export type DashboardGate = 'loading' | 'login' | 'dashboard';

/*
  The dashboard view renders only on 'dashboard'. While the session
  check is unresolved the gate stays on 'loading' and App renders
  its loading fallback in place, so the visitor is never routed to
  the login page on an unresolved check.
*/
export function dashboardGate(phase: AuthPhase): DashboardGate {
  if (phase === 'loading') return 'loading';
  if (phase === 'signed-in') return 'dashboard';
  return 'login';
}

import { Suspense, lazy, useEffect, useState } from 'react';
import { StillSpaceLanding } from './components/StillSpaceLanding';
import { getCopy, type LoginPlan, type SiteLanguage } from './i18n/copy';
import { isSupabaseConfigured } from './lib/supabaseConfig';
import { shouldLoadSupabaseSession } from './lib/supabaseGate';
import {
  dashboardGate,
  nextAuthPhase,
  sessionCheckApplies,
  type AuthPhase,
} from './lib/authGuard';
import { getOwnBusiness } from './lib/data';

// Route-level views and the legal modal are code-split (Phase 3, GT-232):
// the landing page ships without them; each loads on first navigation.
const LoginPage = lazy(() =>
  import('./components/LoginPage').then((m) => ({ default: m.LoginPage })),
);
const DashboardPage = lazy(() =>
  import('./components/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const LegalModal = lazy(() =>
  import('./components/LegalModal').then((m) => ({ default: m.LegalModal })),
);
// The in-site front desk widget is code-split too (GT-233): the landing
// page ships only its floating button weight inside the main bundle's lazy
// boundary; the panel and chat logic load on first paint of the widget.
const ChatWidget = lazy(() =>
  import('./components/ChatWidget').then((m) => ({ default: m.ChatWidget })),
);

function ViewFallback() {
  return <div className="min-h-screen bg-canvas" aria-hidden="true" />;
}

/* GT-289 (L1): the dashboard gate's loading phase and the login
   view's Suspense fallback render a visible, accessible holding
   line on the same canvas shell, instead of the blank aria-hidden
   ViewFallback. The GT-288 authGuard phase logic is untouched; only
   what the loading phase renders changes. */
/* GT-352 (A-351-13): the session-gate hold is a progress
   indicator now, not a bare line. A check that runs past 10s
   names the stall and offers a reload instead of holding the line
   forever; a chunk that fails to load at all is resolved by the
   catch on the session effect below, which routes to signed-out
   so the visitor reaches the site. */
function ViewLoadingStatus() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 10000);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center px-4">
      <div className="text-center">
        <p role="status" className="text-sm text-muted">
          Checking your sign-in...
        </p>
        <progress className="mt-4 w-48 max-w-full" aria-label="Checking your sign-in" />
        {slow ? (
          <>
            <p className="mt-4 text-sm text-muted">
              This is taking longer than usual. Check your connection, then reload the page to try again.
            </p>
            <button
              type="button"
              className="mt-4 inline-flex min-h-[44px] items-center rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink"
              onClick={() => window.location.reload()}
            >
              Reload the page
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}

/* GT-289 (L7), GT-332 (Major 1): an OAuth error return carries an
   error value in the query string or the hash fragment (Supabase
   uses the hash for implicit returns). The notice kind follows the
   value, not the mere presence of an error parameter: an expired
   state (bad_oauth_state, or an otp_expired error value or code)
   names the expired sign-in, a genuine user cancellation
   (access_denied) keeps the cancellation copy, and any other error
   value falls back to the generic failure notice, so an unknown
   provider error is never again labeled a cancellation. No raw
   provider message ever reaches the UI. Reading it only chooses
   the initial view; no session or token handling depends on it. */
function readOAuthErrorNotice(): 'expired' | 'cancelled' | 'failed' | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash.startsWith('#')
    ? window.location.hash.slice(1)
    : window.location.hash;
  const hashParams = new URLSearchParams(hash);
  const error = params.get('error') ?? hashParams.get('error');
  if (!error) return null;
  const errorCode = params.get('error_code') ?? hashParams.get('error_code');
  const value = error.toLowerCase();
  const code = (errorCode ?? '').toLowerCase();
  if (
    value === 'bad_oauth_state' ||
    value === 'otp_expired' ||
    code === 'bad_oauth_state' ||
    code === 'otp_expired'
  ) {
    return 'expired';
  }
  if (value === 'access_denied') return 'cancelled';
  return 'failed';
}

type AppView = 'landing' | 'login' | 'dashboard';

/*
  GT-272: branded 404 view, kept for in-app and local use. Cycle 1
  Phase B removed the SPA catch-all rewrite, so on Vercel an unknown
  path now falls through to public/404.html with a true 404 status.
  /login rewrites to the SPA entry and opens the login view below.
  The specific rewrites (/desk, /developers, /privacy, /terms) win
  by first-match order, and real files are served before rewrites
  by Vercel's filesystem check. The /api prefix is excluded in the
  pattern itself, because the dynamic /api/agent route is not
  matched by the filesystem check: the catch-all /(.*) tried before
  this swallowed it live (GET /api/agent/bookings returned the SPA
  shell), and a bare-group lookahead was rejected by Vercel
  (400 invalid_rewrite). The app's own views all live at the root;
  login and dashboard are state, not paths.
*/
const KNOWN_PATHS = new Set(['/', '/index.html', '/login', '/login.html']);

function isUnknownPath(): boolean {
  if (typeof window === 'undefined') return false;
  return !KNOWN_PATHS.has(window.location.pathname);
}

const LANGUAGE_STORAGE_KEY = 'chatsuki_lang';

/* GT-287: the website is English only (owner Decision 1) and the
   language toggle that could change the locale was removed in
   GT-277, so a legacy chatsuki_lang value must never select the
   Tagalog locale again. The initial language is always English and
   the stored legacy key is removed on load. */
function readInitialLanguage(): SiteLanguage {
  if (typeof window === 'undefined') return 'en';
  try {
    window.localStorage.removeItem(LANGUAGE_STORAGE_KEY);
  } catch {
    // Ignore storage failures in restricted contexts
  }
  return 'en';
}

/* GT-317: the lazy-Supabase gate. The client library now loads only
   when a stored session or an auth return makes a session possible
   (see lib/supabaseGate). A visitor with neither renders the
   signed-out landing without downloading supabase-js at all; a
   returning owner with a stored token gets the exact session check
   and routing this file always ran, one dynamic import later. The
   gate reads only storage key names and URL parameters, never token
   values, and a storage failure opens the gate (fail safe). */
function sessionGateOpen(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return shouldLoadSupabaseSession(window.localStorage, window.location);
  } catch {
    return true;
  }
}

export default function App() {
  const [view, setView] = useState<AppView>(() =>
    typeof window !== 'undefined' &&
      (window.location.pathname === '/login' || window.location.pathname === '/login.html')
      ? 'login'
      : 'landing',
  );
  const [language, setLanguage] = useState<SiteLanguage>(readInitialLanguage);
  /* GT-318: userEmail and businessName start empty. GT-258 seeded
     them from the dictionary's sample demo identity, which let the
     sample business name surface in the header pill for a signed-in
     session whose business row had not loaded yet. The real values
     arrive from the session check or the login form; the sample
     identity stays in copy.ts as labelled demo copy only. */
  const [userEmail, setUserEmail] = useState('');
  const [businessName, setBusinessName] = useState('');
  /* GT-288: the auth state is a phase, not a boolean. In configured
     mode it starts at 'loading' and only resolves when the initial
     session check settles, so the dashboard guard never reads an
     unresolved check as signed out. Demo mode has no async check
     and starts resolved. */
  const [authPhase, setAuthPhase] = useState<AuthPhase>(
    isSupabaseConfigured && sessionGateOpen() ? 'loading' : 'signed-out',
  );
  const signedIn = authPhase === 'signed-in';
  const [legalDoc, setLegalDoc] = useState<'privacy' | 'terms' | null>(null);
  // GT-272: the plan picked on a pricing card, carried into the login
  // view. Null when the visitor came from the header Log in entry.
  const [loginPlan, setLoginPlan] = useState<LoginPlan | null>(null);
  /* GT-289 (L6): the plan restored from the intent key after the
     Google redirect, handed to the dashboard so its confirm panel
     reflects the setup the owner picked before signing in. */
  const [dashboardPlan, setDashboardPlan] = useState<LoginPlan | null>(null);
  /* GT-289 (L7), GT-332 (Major 1): whether this page load carried
     an OAuth error return, and the notice kind read from its error
     value, carried into the login view once the initial session
     check settles with no session. */
  const [oauthErrorNotice] = useState<'expired' | 'cancelled' | 'failed' | null>(
    readOAuthErrorNotice,
  );
  const [loginNotice, setLoginNotice] = useState<'expired' | 'cancelled' | 'failed' | null>(
    null,
  );
  const [unknownPath] = useState<boolean>(isUnknownPath);

  const copy = getCopy(language);

  useEffect(() => {
    document.documentElement.lang = language === 'tl' ? 'tl' : 'en';
  }, [language]);

  /* Cycle 1 Phase B: /login is a real path that opens the login
     view. It carries a distinct document title; the noindex header
     for /login lives in vercel.json. Other views restore the home
     title from index.html. */
  useEffect(() => {
    document.title =
      view === 'login'
        ? 'Log in · Chatsuki'
        : 'Chatsuki | Counter Ticket Front Desk for Philippine Local Businesses';
  }, [view]);

  /* GT-335 F-03: cold-load deep links land on their section. The
     browser cannot scroll to a hash target before React renders it
     (the #root is empty at load), and App previously read the hash
     only for OAuth errors, so /#demo and /#pricing both landed at
     the top. When the landing view is showing and the hash names an
     existing element, scroll to it at once; scroll-margin-top on
     sections (index.css) keeps the target below the sticky header.
     OAuth hashes carry error parameters, so they never match an
     element id and are ignored here. The effect re-runs when the
     view or auth phase settles, so a session check that holds the
     landing on its loading fallback still lands the deep link once
     the landing renders. */
  useEffect(() => {
    if (view !== 'landing') return;
    if (typeof window === 'undefined') return;
    const raw = window.location.hash;
    if (!raw.startsWith('#')) return;
    let id = '';
    try {
      id = decodeURIComponent(raw.slice(1));
    } catch {
      return;
    }
    if (!id || id.includes('=') || id.includes('&')) return;
    const target = document.getElementById(id);
    if (target) target.scrollIntoView({ behavior: 'instant' as ScrollBehavior });
  }, [view, authPhase]);

  useEffect(() => {
    if (!isSupabaseConfigured || !sessionGateOpen()) return;
    let cancelled = false;
    let unsubscribe: () => void = () => undefined;
    /* GT-317: the auth helpers and the client arrive by dynamic
       import, so supabase-js stays out of the landing bundle. The
       gate above has already established that a session is possible;
       everything inside the import callback is the session check
       this effect always ran, unchanged apart from where its
       imports come from. */
    void (async () => {
      const [auth, clientModule] = await Promise.all([
        import('./lib/auth'),
        import('./lib/supabaseClient'),
      ]);
      if (cancelled) return;
      const { getSession, onSessionChange, LOGIN_INTENT_KEY } = auth;
      const { supabaseClient } = clientModule;
      if (!supabaseClient) return;
      /* GT-292: sign-out epoch for the session sequencing race. The
         epoch is captured when the initial session check starts and
         incremented on every SIGNED_OUT event. A SESSION_CHECK result
         whose captured epoch no longer matches is stale (it carries
         the pre-sign-out session) and is dropped, so it cannot flip
         the phase back to signed-in after a sign-out. */
      let signOutEpoch = 0;
      const capturedEpoch = signOutEpoch;
      /* GT-277: a signed-in user never sits on the landing page
         (owner order). The initial session restore at load and a
         genuine SIGNED_IN event route straight to the dashboard,
         matching the demo login's onSuccess path. Token refreshes
         and other session events only refresh the data: they must
         not yank a signed-in owner who chose Back to site back into
         the dashboard. */
      const applySession = async (
        session: Awaited<ReturnType<typeof getSession>>,
        routeToDashboard = false,
      ) => {
        if (cancelled) return;
        if (!session) return;
        setAuthPhase('signed-in');
        if (routeToDashboard) {
          setView('dashboard');
          /* GT-289 (L6): read and clear the intent key on the restore
             that routes to the dashboard. Only the plan string is ever
             read here; no session or token data is stored or read. */
          try {
            const intent = window.sessionStorage.getItem(LOGIN_INTENT_KEY);
            window.sessionStorage.removeItem(LOGIN_INTENT_KEY);
            if (intent === 'pilot' || intent === 'deposit' || intent === 'regular') {
              setDashboardPlan(intent);
            }
          } catch {
            // Storage can be unavailable in restricted contexts; the
            // dashboard then opens exactly as it did before L6.
          }
        }
        if (session.user.email) setUserEmail(session.user.email);
        if (supabaseClient && session.user.id) {
          try {
            const business = await getOwnBusiness(supabaseClient, session.user.id);
            if (!cancelled && business?.name) setBusinessName(business.name);
          } catch {
            // Fall back gracefully to the current business name.
          }
          // GT-302: the GT-234 load of the owner's real price sheet for
          // the site bot is removed. The public widget must never answer
          // from a business sheet (see chatClient); nothing else consumed
          // the loaded sheet.
        }
      };
      /* GT-288: every session signal goes through nextAuthPhase, so a
         null session only signs the user out when it is a definitive
         signal (SIGNED_OUT, or an initial check that resolves with no
         session before any session was established). A transient null
         delivered while the check is resolving, or after sign-in,
         leaves the phase alone instead of bouncing the dashboard to
         the login page. */
      void getSession()
        .then((session) => {
          if (cancelled) return;
          if (!sessionCheckApplies(capturedEpoch, signOutEpoch)) return;
          setAuthPhase((prev) => nextAuthPhase(prev, 'SESSION_CHECK', session));
          /* GT-289 (L7), GT-332 (Major 1): an OAuth error return
             with no session established routes to the login view
             with the notice kind read from the error value
             (expired, cancelled, or failed), instead of leaving
             the visitor on the landing with no message.
             Initial-view routing only. */
          if (!session && oauthErrorNotice) {
            setLoginNotice(oauthErrorNotice);
            setView('login');
          }
          return applySession(session, true);
        })
        .catch(() => {
          if (!cancelled && sessionCheckApplies(capturedEpoch, signOutEpoch)) {
            setAuthPhase((prev) => nextAuthPhase(prev, 'SESSION_CHECK', null));
          }
        });
      unsubscribe = onSessionChange((event, session) => {
        if (cancelled) return;
        if (event === 'SIGNED_OUT') signOutEpoch += 1;
        setAuthPhase((prev) => nextAuthPhase(prev, event, session));
        if (session) {
          void applySession(session, event === 'SIGNED_IN');
        }
      }).unsubscribe;
    })().catch(() => {
      /* GT-352 (A-351-13): a supabase-js chunk that fails to
         download used to leave the phase on 'loading' forever,
         with the bare loading line and no failure copy. Resolve
         the gate to signed-out instead, so the visitor reaches
         the site instead of the hold. */
      if (cancelled) return;
      console.warn('Chatsuki: the session check failed to load; showing the site signed out.');
      setAuthPhase((prev) => nextAuthPhase(prev, 'SESSION_CHECK', null));
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  /* GT-287: no language toggle remains in the UI, so this handler is
     unreachable in practice; it now only updates state and no longer
     writes the legacy chatsuki_lang key. */
  const handleLanguageChange = (nextLanguage: SiteLanguage) => {
    setLanguage(nextLanguage);
  };

  /* GT-292: local sign-out is deterministic. The local state is
     cleared first and unconditionally, so the user leaves the
     dashboard even when the server sign-out call fails or rejects.
     The server result is only logged: App has no toast or notice
     seam (loginNotice covers only the OAuth error return states on
     the login view), and adding new UI is out of scope for this
     phase, so a failed server call is reported to the console
     instead of being silently swallowed or blocking the sign-out. */
  const handleSignOut = () => {
    setAuthPhase('signed-out');
    setView('landing');
    if (isSupabaseConfigured) {
      void import('./lib/auth')
        .then(({ signOutSupabase }) => signOutSupabase())
        .then(({ error }) => {
          if (error) {
            console.warn('Chatsuki: server sign-out failed; local sign-out completed.', error);
          }
        })
        .catch((err: unknown) => {
          console.warn('Chatsuki: server sign-out failed; local sign-out completed.', err);
        });
    }
  };

  const openLogin = (plan?: LoginPlan) => {
    // GT-233 defect fix: once the demo sign-in has happened, the entry
    // points lead to the Dashboard instead of asking for a login again.
    if (signedIn) {
      setView('dashboard');
    } else {
      // GT-272: remember which pricing card (if any) brought the
      // visitor here so the login copy quotes that plan.
      setLoginPlan(plan ?? null);
      setView('login');
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  if (unknownPath) {
    return (
      <div className="min-h-screen bg-canvas text-ink flex flex-col animate-view-enter">
        <header className="border-b border-line bg-surface">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
            <a
              href="/"
              className="inline-flex min-h-[44px] items-center gap-2.5 font-serif text-lg font-semibold tracking-tight text-ink"
            >
              <img
                src="/brand/icon-192.png"
                alt=""
                width={192}
                height={192}
                className="h-8 w-8 shrink-0 object-contain"
              />
              {copy.nav.brand}
            </a>
            {/* GT-277: the language pill is removed by owner order;
                the language state stays in App for restore. */}
          </div>
        </header>
        <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-16">
          <div className="w-full max-w-md rounded-xl border border-line bg-card p-6 sm:p-8 text-center shadow-[0_28px_72px_-16px_rgba(28,27,24,0.26)]">
            <h1 className="text-3xl font-semibold text-ink">{copy.notFound.heading}</h1>
            <p className="mt-3 text-sm leading-relaxed text-muted">{copy.notFound.body}</p>
            <a
              href="/"
              className="mt-6 inline-flex min-h-[48px] items-center rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink hover:bg-accent-hover"
            >
              {copy.notFound.homeLabel}
            </a>
            <nav
              aria-label="Recovery"
              className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-1"
            >
              <a href="/#pricing" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-ink">
                Pricing
              </a>
              <a href="/#faq" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-ink">
                FAQ
              </a>
              <a
                href="mailto:epimetheus.support@gmail.com"
                className="inline-flex min-h-[44px] items-center text-sm font-semibold text-ink"
              >
                epimetheus.support@gmail.com
              </a>
            </nav>
          </div>
        </main>
        {/* GT-277: the owner credit line is removed by owner order. */}
      </div>
    );
  }

  if (view === 'login') {
    return (
      <Suspense fallback={<ViewLoadingStatus />}>
        <div className="animate-view-enter">
        <LoginPage
        copy={copy.login}
        navCopy={copy.nav}
        trustItems={copy.hero.trustItems}
        brand={copy.nav.brand}
        language={language}
        plan={loginPlan}
        notice={loginNotice}
        onLanguageChange={handleLanguageChange}
        onBack={() => {
          if (window.location.pathname === '/login') {
            window.history.replaceState(null, '', '/');
          }
          setView('landing');
        }}
        onSuccess={(email, bizName) => {
          setUserEmail(email);
          setBusinessName(bizName);
          setAuthPhase('signed-in');
          setView('dashboard');
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        }}
        />
        </div>
      </Suspense>
    );
  }

  /* GT-288: while the session check is unresolved, the dashboard
     view holds on the loading fallback instead of bouncing to the
     login page; the login page renders only once the check has
     resolved with no session (dashboardGate in lib/authGuard). */
  if (view === 'dashboard' && dashboardGate(authPhase) === 'loading') {
    return <ViewLoadingStatus />;
  }

  if (view === 'dashboard' && dashboardGate(authPhase) === 'login') {
    return (
      <Suspense fallback={<ViewLoadingStatus />}>
        <div className="animate-view-enter">
        <LoginPage
          copy={copy.login}
          navCopy={copy.nav}
          trustItems={copy.hero.trustItems}
          brand={copy.nav.brand}
          language={language}
          plan={loginPlan}
          notice={loginNotice}
          onLanguageChange={handleLanguageChange}
          onBack={() => {
          if (window.location.pathname === '/login') {
            window.history.replaceState(null, '', '/');
          }
          setView('landing');
        }}
          onSuccess={(email, bizName) => {
            setUserEmail(email);
            setBusinessName(bizName);
            setAuthPhase('signed-in');
            setView('dashboard');
            window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
          }}
        />
        </div>
      </Suspense>
    );
  }

  if (view === 'dashboard') {
    return (
      <>
        <Suspense fallback={<ViewFallback />}>
          <div className="animate-view-enter">
          <DashboardPage
          copy={copy.dashboard}
          navCopy={copy.nav}
          brand={copy.nav.brand}
          language={language}
          onLanguageChange={handleLanguageChange}
          userEmail={userEmail}
          businessName={businessName}
          plan={dashboardPlan ?? loginPlan}
          onBackToSite={() => setView('landing')}
          onLogout={handleSignOut}
          />
          </div>
        </Suspense>
        {/*
          GT-308: the Chatsuki support cat lives on the dashboard
          too, exactly as on the landing: same widget, same
          published Chatsuki grounding, no business sheet (the
          GT-302 removal stands; a client's own bot is tested only
          in the dashboard's Test Your Bot tab). It renders as a
          sibling of the animated wrapper, never inside it, so the
          fixed launcher never sits under a transformed ancestor.
          A signed-in owner's Start a pilot tap needs no route
          change (they are already in the dashboard); a demo
          visitor still goes to the login flow.
        */}
        <Suspense fallback={null}>
          <ChatWidget
            copy={copy.widget}
            language={language}
            onStartPilot={signedIn ? () => setView('dashboard') : openLogin}
          />
        </Suspense>
      </>
    );
  }
  /* GT-292: post-auth landing flash fix. The initial view is the
     landing, and before this check it rendered unconditionally while
     the session check was still unresolved, so a returning signed-in
     user saw the public landing first and was then routed to the
     dashboard. While the phase is loading the landing view now holds
     on the same loading fallback the dashboard gate uses. Demo mode
     starts resolved (signed-out), so it never hits this hold. */
  if (view === 'landing' && dashboardGate(authPhase) === 'loading') {
    return <ViewLoadingStatus />;
  }

  return (
    <div id="top" className="min-h-screen">
      {/* GT-293 Phase C: the landing view-enter animation is applied
          to the StillSpaceLanding root itself (its root carries the
          chatsuki-view-enter class), NOT to this wrapper. ChatWidget
          and LegalModal are siblings of StillSpaceLanding inside
          this wrapper, outside the animated subtree, so the fixed
          chat launcher never sits under a transformed ancestor. */}
      {/* GT-269: the landing presentation is now Egris's Still Space /
          Indigo Evening design (StillSpaceLanding). Every functional
          path the old landing carried is wired through its props: the
          EN/TL toggle drives the App language state, Log in and the
          pricing buttons call openLogin, Privacy and Terms open the
          LegalModal, and the real ChatWidget below is unchanged. */}
      <StillSpaceLanding
        language={language}
        onLanguageChange={handleLanguageChange}
        onStartPilot={openLogin}
        loginLabel={signedIn && businessName ? businessName : copy.nav.login}
        privacyLabel={copy.footer.privacy}
        termsLabel={copy.footer.terms}
        onOpenLegal={(doc) => setLegalDoc(doc)}
        brandIconSrc="/brand/icon-96.webp?v=edd5ba7e"
      />

      <Suspense fallback={null}>
        <LegalModal doc={legalDoc} copy={copy.legal} onClose={() => setLegalDoc(null)} />
      </Suspense>

      <Suspense fallback={null}>
        <ChatWidget copy={copy.widget} language={language} onStartPilot={openLogin} />
      </Suspense>
    </div>
  );
}

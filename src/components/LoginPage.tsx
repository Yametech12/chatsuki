import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, Check } from 'lucide-react';
import type { LoginPlan, SiteCopy, SiteLanguage } from '../i18n/copy';
import { isSupabaseConfigured } from '../lib/supabaseClient';
import { isGoogleSignInEnabled, signInWithGoogle, LOGIN_INTENT_KEY } from '../lib/auth';

interface LoginPageProps {
  copy: SiteCopy['login'];
  navCopy: SiteCopy['nav'];
  trustItems: SiteCopy['hero']['trustItems'];
  brand: string;
  language: SiteLanguage;
  /* GT-272: the plan chosen on the pricing cards, when the visitor
     arrived from one. Null (header Log in) keeps the pilot wording. */
  plan?: LoginPlan | null;
  /* GT-289 (L7), GT-332 (Major 1): set when the page load carried
     an OAuth error return and no session was established, so the
     login view opens on the notice kind read from the error value
     (expired, cancelled, or failed) instead of the visitor landing
     silently on the marketing page. */
  notice?: 'cancelled' | 'expired' | 'failed' | null;
  onLanguageChange: (language: SiteLanguage) => void;
  onSuccess: (email: string, businessName: string) => void;
  onBack: () => void;
}

const SUPPORT_EMAIL_PATTERN = /([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/;

/* GT-289 (L5, L7): renders fixed human copy with the support address
   as a mailto link. The raw provider error never reaches the UI. */
function renderWithSupportLink(text: string) {
  return text.split(SUPPORT_EMAIL_PATTERN).map((part, index) =>
    SUPPORT_EMAIL_PATTERN.test(part) ? (
      <a
        key={index}
        href={`mailto:${part}`}
        className="underline hover:text-accent"
      >
        {part}
      </a>
    ) : (
      <span key={index}>{part}</span>
    ),
  );
}

export function LoginPage({
  copy,
  trustItems,
  brand,
  plan,
  notice,
  onSuccess,
  onBack,
}: LoginPageProps) {
  const planCopy = copy.plans[plan ?? 'pilot'];
  // GT-257 Phase 1: the sample values are placeholders only (copy
  // businessPlaceholder / emailPlaceholder). They used to be prefilled
  // state values, which read as a real account in a clean session.
  const [businessName, setBusinessName] = useState('');
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  // GT-245: in configured mode, ask the auth server whether the Google
  // provider is actually on. Until it is, the button stays disabled with
  // an honest note instead of failing into a raw OAuth error. Unconfigured
  // (demo) mode never probes and behaves exactly as before.
  const [googleOff, setGoogleOff] = useState(false);
  /* GT-289 (L8): the probe window is its own UI state. It starts true
     in configured mode and clears when the probe settles, so the
     button cannot be pressed before the site knows whether Google
     sign-in is on. The probe logic and its fail-open behavior in
     auth.ts are unchanged. */
  const [probing, setProbing] = useState(isSupabaseConfigured);
  /* GT-289 (L4): pending while the OAuth call is in flight, so the
     button disables and says what it is doing instead of sitting
     silent until the browser leaves for Google. */
  const [pending, setPending] = useState(false);
  /* GT-292: synchronous OAuth lock. The pending state above updates
     asynchronously, so a fast double click (or a double submit in
     the same frame) could call signInWithGoogle twice before React
     re-rendered the button as disabled. This ref flips in the same
     synchronous handler turn, closing that gap. It is released only
     on the error path; on success the browser is leaving for Google
     and the lock stays held so no second call can slip in during
     the redirect. */
  const oauthLockRef = useRef(false);
  /* GT-289 (L5, L7), GT-332 (Major 1): the alert area shows fixed
     human copy for the OAuth failure, cancellation, and expired
     states, never a raw provider message. Seeded from the L7 notice
     on first render. */
  const [alertKind, setAlertKind] = useState<'oauth' | 'cancelled' | 'expired' | 'failed' | null>(
    notice ?? null,
  );

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    isGoogleSignInEnabled()
      .then((enabled) => {
        if (!cancelled) {
          setGoogleOff(!enabled);
          setProbing(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setGoogleOff(false);
          setProbing(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSupabaseConfigured) {
      if (oauthLockRef.current) return;
      oauthLockRef.current = true;
      if (googleOff) {
        oauthLockRef.current = false;
        setError(copy.googlePending);
        return;
      }
      /* GT-289 (L6): persist ONLY the picked plan string before the
         OAuth call, so it survives the full-page Google redirect.
         Nothing about the session or any token is stored. */
      try {
        window.sessionStorage.setItem(LOGIN_INTENT_KEY, plan ?? 'none');
      } catch {
        // Storage can be unavailable in restricted contexts; the
        // sign-in itself proceeds exactly as before.
      }
      setError('');
      setAlertKind(null);
      setPending(true);
      try {
        const { error: oauthError } = await signInWithGoogle();
        if (oauthError) {
          oauthLockRef.current = false;
          setPending(false);
          setAlertKind('oauth');
        }
      } catch {
        oauthLockRef.current = false;
        setPending(false);
        setAlertKind('oauth');
      }
      return;
    }
    const cleanEmail = email.trim();
    const cleanBusiness = businessName.trim();
    if (!cleanBusiness) {
      setError(copy.errorMissingBusiness);
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError(copy.errorInvalidEmail);
      return;
    }
    setError('');
    onSuccess(cleanEmail, cleanBusiness);
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <header className="border-b border-line bg-surface/92 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-3 min-[375px]:px-4 sm:px-6 py-3 flex flex-wrap min-[360px]:flex-nowrap items-center justify-between gap-2 sm:gap-4">
          {/* GT-289 (P2R5): the brand is a plain non-interactive mark
              here. It used to be a second, unlabeled back button
              duplicating the Back to site button beside it, which
              stays as the single way back. */}
          <div className="min-h-[44px] inline-flex items-center gap-2.5 font-serif text-base min-[375px]:text-lg font-semibold tracking-tight text-ink whitespace-nowrap shrink-0 px-1">
            <img
              src="/brand/icon-192.png?v=614599a3"
              alt=""
              width={192}
              height={192}
              className="h-8 w-8 shrink-0 object-contain"
            />
            {brand}
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* GT-277: the language pill is removed by owner order;
                the language props stay wired in App for restore. */}
            <button
              type="button"
              onClick={onBack}
              className="group min-h-[44px] min-w-[44px] inline-flex items-center gap-1.5 px-2 text-xs sm:text-sm font-medium text-muted hover:text-accent hover:bg-surface active:scale-[0.98] transition-[color,background-color,transform] duration-state ease-press cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded"
            >
              <ArrowLeft className="h-4 w-4 transition-transform duration-state ease-press group-hover:-translate-x-0.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{copy.backToSite}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-16">
        <div className="w-full max-w-md rounded-3xl border border-line bg-card p-6 sm:p-8 shadow-[0_28px_72px_-16px_rgba(28,27,24,0.26)] transition-[border-color] duration-state ease-press hover:border-accent/35">
          <p className="text-xs font-semibold uppercase tracking-eyebrow text-muted">
            {planCopy.eyebrow}
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-ink">{planCopy.heading}</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">{planCopy.subtitle}</p>
          {/* GT-289 (L3): one value line naming what signing in gives
              the owner, the same line under every plan subtitle. */}
          <p className="mt-2 text-sm leading-relaxed text-muted">{copy.valueLine}</p>

          <form onSubmit={handleContinue} className="mt-6 space-y-4">
            {/* GT-289 (L2): in configured mode the business name and
                email fields are not rendered at all. handleContinue
                never read them in that mode; they only function in
                the unconfigured demo branch below, where they are
                the actual demo sign-in. */}
            {!isSupabaseConfigured && (
              <>
                <div>
                  <label
                    htmlFor="login-business-name"
                    className="block text-xs font-medium text-muted"
                  >
                    {copy.businessLabel}
                  </label>
                  <input
                    id="login-business-name"
                    type="text"
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder={copy.businessPlaceholder}
                    className="mt-2 min-h-[44px] w-full rounded-2xl border border-field bg-canvas px-4 py-2.5 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-2 focus:outline-offset-2 focus:outline-accent transition-colors duration-state ease-press"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-google-email"
                    className="block text-xs font-medium text-muted"
                  >
                    {copy.emailLabel}
                  </label>
                  <input
                    id="login-google-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={copy.emailPlaceholder}
                    className="mt-2 min-h-[44px] w-full rounded-2xl border border-field bg-canvas px-4 py-2.5 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-2 focus:outline-offset-2 focus:outline-accent transition-colors duration-state ease-press"
                  />
                </div>
              </>
            )}

            {alertKind ? (
              <p role="alert" className="flex items-center gap-2 text-xs font-medium text-warning">
                <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>
                  {renderWithSupportLink(
                    alertKind === 'cancelled'
                      ? copy.signInCancelled
                      : alertKind === 'expired'
                        ? copy.signInExpired
                        : copy.errorOAuth,
                  )}
                </span>
              </p>
            ) : error ? (
              <p role="alert" className="flex items-center gap-2 text-xs font-medium text-warning">
                <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>{error}</span>
              </p>
            ) : null}

            <button
              type="submit"
              disabled={pending || probing || (isSupabaseConfigured && googleOff)}
              className="mt-2 min-h-[48px] w-full rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink hover:bg-accent-hover active:translate-y-[1px] active:scale-[0.98] transition-[background-color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-accent"
            >
              {probing ? copy.probingBtn : pending ? copy.pendingBtn : copy.submitBtn}
            </button>

            {isSupabaseConfigured && googleOff && (
              <p className="text-xs leading-relaxed text-muted">{copy.googlePending}</p>
            )}
          </form>

          <ul className="mt-6 pt-6 border-t border-line space-y-2.5 text-xs text-muted">
            {trustItems.map((item) => (
              <li key={item} className="flex items-center gap-2">
                <Check
                  className="h-4 w-4 text-accent shrink-0"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </main>
    </div>
  );
}

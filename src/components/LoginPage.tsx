import { useEffect, useState } from 'react';
import { AlertCircle, ArrowLeft, Check } from 'lucide-react';
import type { LoginPlan, SiteCopy, SiteLanguage } from '../i18n/copy';
import { isSupabaseConfigured } from '../lib/supabaseClient';
import { isGoogleSignInEnabled, signInWithGoogle } from '../lib/auth';

interface LoginPageProps {
  copy: SiteCopy['login'];
  navCopy: SiteCopy['nav'];
  trustItems: SiteCopy['hero']['trustItems'];
  brand: string;
  language: SiteLanguage;
  /* GT-272: the plan chosen on the pricing cards, when the visitor
     arrived from one. Null (header Log in) keeps the pilot wording. */
  plan?: LoginPlan | null;
  onLanguageChange: (language: SiteLanguage) => void;
  onSuccess: (email: string, businessName: string) => void;
  onBack: () => void;
}

export function LoginPage({
  copy,
  navCopy,
  trustItems,
  brand,
  language,
  plan,
  onLanguageChange,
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

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    let cancelled = false;
    isGoogleSignInEnabled()
      .then((enabled) => {
        if (!cancelled) setGoogleOff(!enabled);
      })
      .catch(() => {
        if (!cancelled) setGoogleOff(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSupabaseConfigured) {
      if (googleOff) {
        setError(copy.googlePending);
        return;
      }
      const { error: oauthError } = await signInWithGoogle();
      if (oauthError) {
        setError(oauthError.message);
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
          <button
            type="button"
            onClick={onBack}
            className="min-h-[44px] inline-flex items-center gap-2.5 font-serif text-base min-[375px]:text-lg font-semibold tracking-tight text-ink hover:text-accent active:scale-[0.98] transition-[color,transform] duration-state ease-press cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded px-1"
          >
            <img
              src="/brand/icon-192.png"
              alt=""
              width={192}
              height={192}
              className="h-8 w-8 rounded-[10px] shrink-0 bg-white ring-1 ring-line shadow-[0_2px_8px_-2px_rgba(82,32,129,0.25)]"
            />
            {brand}
          </button>

          <div className="flex items-center gap-2 sm:gap-3">
            <div
              className="inline-flex items-center gap-1 rounded-full border border-line bg-canvas p-1"
              role="group"
              aria-label={navCopy.languageAria}
            >
              <button
                type="button"
                onClick={() => onLanguageChange('en')}
                aria-pressed={language === 'en'}
                className={`min-h-[44px] min-w-[44px] rounded-full px-2.5 sm:px-3 py-2 text-xs font-semibold active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  language === 'en'
                    ? 'border border-accent/65 bg-card text-accent'
                    : 'border border-transparent text-muted hover:text-ink'
                }`}
              >
                <span className="sm:hidden">EN</span>
                <span className="hidden sm:inline">{navCopy.langLabelEn}</span>
              </button>
              <button
                type="button"
                onClick={() => onLanguageChange('tl')}
                aria-pressed={language === 'tl'}
                className={`min-h-[44px] min-w-[44px] rounded-full px-2.5 sm:px-3 py-2 text-xs font-semibold active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  language === 'tl'
                    ? 'border border-accent/65 bg-card text-accent'
                    : 'border border-transparent text-muted hover:text-ink'
                }`}
              >
                <span className="sm:hidden">TL</span>
                <span className="hidden sm:inline">{navCopy.langLabelTl}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] min-w-[44px] inline-flex items-center gap-1.5 px-2 text-xs sm:text-sm font-medium text-muted hover:text-accent active:scale-[0.98] transition-[color,transform] duration-state ease-press cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{copy.backToSite}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-16">
        <div className="w-full max-w-md rounded-3xl border border-line bg-card p-6 sm:p-8 shadow-[0_28px_72px_-16px_rgba(82,32,129,0.26)] transition-[border-color] duration-state ease-press hover:border-accent/35">
          <p className="text-xs font-semibold uppercase tracking-eyebrow text-muted">
            {planCopy.eyebrow}
          </p>
          <h1 className="mt-2 text-3xl font-semibold text-ink">{planCopy.heading}</h1>
          <p className="mt-3 text-sm leading-relaxed text-muted">{planCopy.subtitle}</p>

          <form onSubmit={handleContinue} className="mt-6 space-y-4">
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
                className="mt-2 min-h-[44px] w-full rounded-2xl border border-line bg-canvas px-4 py-2.5 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none transition-colors duration-state ease-press"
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
                className="mt-2 min-h-[44px] w-full rounded-2xl border border-line bg-canvas px-4 py-2.5 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none transition-colors duration-state ease-press"
              />
            </div>

            {error && (
              <p role="alert" className="flex items-center gap-2 text-xs font-medium text-warning">
                <AlertCircle className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>{error}</span>
              </p>
            )}

            <button
              type="submit"
              disabled={isSupabaseConfigured && googleOff}
              className="mt-2 min-h-[48px] w-full rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink hover:bg-accent-hover active:translate-y-[1px] active:scale-[0.98] transition-[background-color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-accent"
            >
              {copy.submitBtn}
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

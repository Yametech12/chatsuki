import { Suspense, lazy, useEffect, useState } from 'react';
import { Check, FileSpreadsheet, MessageSquare } from 'lucide-react';
import { HeroShowcase } from './components/HeroShowcase';
import { HowItWorks } from './components/HowItWorks';
import { InteractiveDemo } from './components/InteractiveDemo';
import { PilotPricing } from './components/PilotPricing';
import { ProblemsSection } from './components/ProblemsSection';
import { getCopy, type SiteLanguage } from './i18n/copy';
import { isSupabaseConfigured, supabaseClient } from './lib/supabaseClient';
import { getSession, onSessionChange, signOutSupabase } from './lib/auth';
import { getOwnBusiness } from './lib/data';
import { resolveBusinessSheet } from './lib/businessSheet';
import type { PriceSheetItem } from './utils/demoBot';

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

/*
  GT-233 sign of life: one business type at a time, rotating through the
  same ten names the Problems section lists (the copy's own strings, so the
  rotation follows the language toggle and invents nothing). Decorative:
  the full list is readable in the Problems section, so this is aria-hidden.
  Under reduced motion it rests on the first type.
*/
function BusinessTypeRotator({ types }: { types: string[] }) {
  const [index, setIndex] = useState(0);
  const [reducedMotion] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    if (reducedMotion || types.length < 2) return;
    const id = window.setInterval(() => {
      if (!document.hidden) {
        setIndex((current) => (current + 1) % types.length);
      }
    }, 2400);
    return () => window.clearInterval(id);
  }, [reducedMotion, types.length]);

  return (
    <div className="mt-6 flex min-h-7 items-center gap-3" aria-hidden="true">
      <span className="pulse-dot">
        <span className="pulse-ring" />
      </span>
      <span
        key={`${types[0] ?? ''}-${index}`}
        className="rotator-word font-serif text-xl leading-snug text-ink"
      >
        {types[index]}
      </span>
    </div>
  );
}

type AppView = 'landing' | 'login' | 'dashboard';

const LANGUAGE_STORAGE_KEY = 'chatsuki_lang';

function readInitialLanguage(): SiteLanguage {
  if (typeof window === 'undefined') return 'en';
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    return saved === 'tl' ? 'tl' : 'en';
  } catch {
    return 'en';
  }
}

export default function App() {
  const [view, setView] = useState<AppView>('landing');
  const [language, setLanguage] = useState<SiteLanguage>(readInitialLanguage);
  const [userEmail, setUserEmail] = useState('owner@kapekalma.ph');
  const [businessName, setBusinessName] = useState('Kape Kalma Cafe');
  const [signedIn, setSignedIn] = useState(false);
  const [liveSheet, setLiveSheet] = useState<PriceSheetItem[] | null>(null);
  const [legalDoc, setLegalDoc] = useState<'privacy' | 'terms' | null>(null);

  const copy = getCopy(language);

  useEffect(() => {
    document.documentElement.lang = language === 'tl' ? 'tl' : 'en';
  }, [language]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabaseClient) return;
    let cancelled = false;
    const applySession = async (session: Awaited<ReturnType<typeof getSession>>) => {
      if (cancelled) return;
      if (!session) return;
      setSignedIn(true);
      if (session.user.email) setUserEmail(session.user.email);
      if (supabaseClient && session.user.id) {
        try {
          const business = await getOwnBusiness(supabaseClient, session.user.id);
          if (!cancelled && business?.name) setBusinessName(business.name);
        } catch {
          // Fall back gracefully to the current business name.
        }
        // GT-234 Phase C: load the owner's real price sheet for the demo
        // and the site bot. Null on any gap keeps the local sheet.
        const sheet = await resolveBusinessSheet(supabaseClient, session.user.id).catch(
          () => null,
        );
        if (!cancelled) setLiveSheet(sheet);
      }
    };
    void getSession().then(applySession).catch(() => undefined);
    const { unsubscribe } = onSessionChange((_event, session) => {
      if (session) {
        void applySession(session);
      } else if (!cancelled) {
        setSignedIn(false);
        setLiveSheet(null);
      }
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const handleLanguageChange = (nextLanguage: SiteLanguage) => {
    setLanguage(nextLanguage);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLanguage);
    } catch {
      // Ignore storage failures in restricted contexts
    }
  };

  const openLogin = () => {
    // GT-233 defect fix: once the demo sign-in has happened, the entry
    // points lead to the Dashboard instead of asking for a login again.
    if (signedIn) {
      setView('dashboard');
    } else {
      setView('login');
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  if (view === 'login') {
    return (
      <Suspense fallback={<ViewFallback />}>
        <LoginPage
        copy={copy.login}
        trustItems={copy.hero.trustItems}
        brand={copy.nav.brand}
        language={language}
        onLanguageChange={handleLanguageChange}
        onBack={() => setView('landing')}
        onSuccess={(email, bizName) => {
          setUserEmail(email);
          setBusinessName(bizName);
          setSignedIn(true);
          setView('dashboard');
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        }}
        />
      </Suspense>
    );
  }

  if (view === 'dashboard' && !signedIn) {
    return (
      <Suspense fallback={<ViewFallback />}>
        <LoginPage
          copy={copy.login}
          trustItems={copy.hero.trustItems}
          brand={copy.nav.brand}
          language={language}
          onLanguageChange={handleLanguageChange}
          onBack={() => setView('landing')}
          onSuccess={(email, bizName) => {
            setUserEmail(email);
            setBusinessName(bizName);
            setSignedIn(true);
            setView('dashboard');
            window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
          }}
        />
      </Suspense>
    );
  }

  if (view === 'dashboard') {
    return (
      <Suspense fallback={<ViewFallback />}>
        <DashboardPage
        copy={copy.dashboard}
        brand={copy.nav.brand}
        language={language}
        onLanguageChange={handleLanguageChange}
        userEmail={userEmail}
        businessName={businessName}
        onBackToSite={() => setView('landing')}
        onLogout={() => {
          if (isSupabaseConfigured) {
            void signOutSupabase().catch(() => undefined);
          }
          setSignedIn(false);
          setLiveSheet(null);
          setView('landing');
        }}
        />
      </Suspense>
    );
  }

  return (
    <div id="top" className="min-h-screen bg-canvas text-ink">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-line bg-surface/92 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-3 min-[375px]:px-4 sm:px-6 py-2.5 flex flex-wrap min-[360px]:flex-nowrap items-center justify-between gap-2 sm:gap-4">
          <a
            href="#top"
            className="min-h-[44px] inline-flex items-center font-serif text-base min-[375px]:text-lg sm:text-xl font-semibold tracking-tight text-ink whitespace-nowrap shrink-0 hover:text-accent active:scale-[0.98] transition-[color,transform] duration-state ease-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded px-1"
          >
            {copy.nav.brand}
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-4 text-sm text-muted"
          >
            <a
              href="#demo"
              className="min-h-[44px] inline-flex items-center px-2 hover:text-accent hover:underline underline-offset-4 active:scale-[0.98] transition-[color,transform] duration-state ease-press whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded"
            >
              {copy.nav.demo}
            </a>
            <a
              href="#problems"
              className="min-h-[44px] inline-flex items-center px-2 hover:text-accent hover:underline underline-offset-4 active:scale-[0.98] transition-[color,transform] duration-state ease-press whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded"
            >
              {copy.nav.problems}
            </a>
            <a
              href="#how-it-works"
              className="min-h-[44px] inline-flex items-center px-2 hover:text-accent hover:underline underline-offset-4 active:scale-[0.98] transition-[color,transform] duration-state ease-press whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded"
            >
              {copy.nav.howItWorks}
            </a>
            <a
              href="#pricing"
              className="min-h-[44px] inline-flex items-center px-2 hover:text-accent hover:underline underline-offset-4 active:scale-[0.98] transition-[color,transform] duration-state ease-press whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded"
            >
              {copy.nav.pricing}
            </a>
            <button
              type="button"
              onClick={openLogin}
              className="min-h-[44px] min-w-[44px] inline-flex items-center px-2 hover:text-accent hover:underline underline-offset-4 active:scale-[0.98] transition-[color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded"
            >
              {signedIn ? (
                <span className="max-w-[180px] truncate">{businessName}</span>
              ) : (
                copy.nav.login
              )}
            </button>
          </nav>

          <div className="flex items-center gap-1.5 min-[375px]:gap-2 sm:gap-3 shrink-0">
            <div
              className="inline-flex items-center gap-1 rounded-full border border-line bg-canvas p-1"
              role="group"
              aria-label="Site language"
              data-testid="site-language-toggle"
            >
              <button
                type="button"
                onClick={() => handleLanguageChange('en')}
                aria-pressed={language === 'en'}
                className={`min-h-[44px] min-w-[44px] rounded-full px-2.5 sm:px-3 py-2 text-xs font-semibold active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  language === 'en'
                    ? 'border border-accent/65 bg-card text-accent'
                    : 'border border-transparent text-muted hover:text-ink'
                }`}
              >
                <span className="sm:hidden">EN</span>
                <span className="hidden sm:inline">{copy.nav.langLabelEn}</span>
              </button>
              <button
                type="button"
                onClick={() => handleLanguageChange('tl')}
                aria-pressed={language === 'tl'}
                className={`min-h-[44px] min-w-[44px] rounded-full px-2.5 sm:px-3 py-2 text-xs font-semibold active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                  language === 'tl'
                    ? 'border border-accent/65 bg-card text-accent'
                    : 'border border-transparent text-muted hover:text-ink'
                }`}
              >
                <span className="sm:hidden">TL</span>
                <span className="hidden sm:inline">{copy.nav.langLabelTl}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={openLogin}
              className="min-h-[44px] min-w-[44px] rounded-full bg-accent px-3 min-[375px]:px-4 sm:px-5 py-2.5 text-micro min-[375px]:text-xs sm:text-sm font-semibold text-accent-ink hover:bg-accent-hover active:translate-y-[1px] active:scale-[0.98] transition-[background-color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              {copy.nav.startPilot}
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden py-6 sm:py-16 lg:py-24 bg-canvas">
          {/* Graded Hero Backdrop: cafe photo graded into deep warm obsidian.
              GT-233 defect fix: the GT-232 grade buried the photo (0.32
              opacity under three scrims read as near-black). The photo now
              carries real presence on the right and lower hero, while the
              left text zone keeps a heavy scrim so headline, subtext, and
              muted lines stay at or above their measured contrast floors
              (ink on canvas 17.11:1, muted on canvas 5.65:1). The showcase
              cards are opaque, so no text sits directly on the photo. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden bg-gradient-to-br from-surface via-canvas to-card"
          >
            <img
              src="/src/assets/images/hero_cafe_ambient_1795948392775.jpg"
              alt=""
              width={960}
              height={540}
              decoding="async"
              fetchPriority="high"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="h-full w-full object-cover object-center opacity-[0.55] grayscale-[30%] sepia-[20%] contrast-[1.06] brightness-[0.95]"
            />
            <div
              className="absolute inset-0 mix-blend-soft-light"
              style={{
                background:
                  'linear-gradient(135deg, rgba(14, 14, 16, 0.86) 0%, rgba(212, 175, 106, 0.08) 54%, rgba(26, 26, 31, 0.9) 100%)',
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(14, 14, 16, 0.78) 0%, rgba(14, 14, 16, 0.4) 44%, var(--color-canvas) 100%)',
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, rgba(14, 14, 16, 0.95) 0%, rgba(14, 14, 16, 0.84) 50%, rgba(14, 14, 16, 0.58) 100%)',
              }}
            />
          </div>

          <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
            {/* Phone: Headline -> Layered 2D Showcase (visible first screen) -> Details/CTAs. Desktop: 2-column split */}
            <div className="grid gap-y-6 lg:gap-y-6 gap-x-10 lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:items-start">
              {/* Headline block */}
              <div className="lg:col-span-5 lg:col-start-1 lg:row-start-1 text-left">
                <p className="text-xs font-semibold uppercase tracking-eyebrow text-accent">
                  {copy.hero.eyebrow}
                </p>

                <h1 className="mt-3 text-display-lg sm:text-display-xl lg:text-display-2xl font-semibold tracking-display text-ink">
                  {copy.hero.headline}
                </h1>
              </div>

              {/* Hero Engine: Layered 2D Composition. The showcase takes 7 of
                  12 columns (was 6) so the proof, not the pitch, is the
                  largest object in the first screen. */}
              <div className="lg:col-span-7 lg:col-start-6 lg:row-start-1 lg:row-span-2 lg:pt-1">
                <HeroShowcase copy={copy.hero.showcase} />
              </div>

              {/* Supporting copy, CTAs, and trust lines */}
              <div className="lg:col-span-5 lg:col-start-1 lg:row-start-2 text-left">
                <p className="text-base sm:text-lg leading-relaxed text-ink/90">
                  {copy.hero.subtext}
                </p>

                <p className="mt-4 text-base font-medium text-ink">{copy.hero.localLine}</p>

                <p className="mt-2 text-sm text-muted">{copy.hero.audienceLine}</p>

                <div className="mt-6 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={openLogin}
                    className="min-h-[48px] min-w-[44px] rounded-full bg-accent px-8 py-3 text-base font-semibold text-accent-ink hover:bg-accent-hover active:translate-y-[1px] active:scale-[0.98] transition-[background-color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
                  >
                    {copy.hero.primaryCta}
                  </button>
                  <a
                    href="#demo"
                    className="min-h-[48px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-line bg-card px-6 py-3 text-sm sm:text-base font-medium text-ink hover:border-accent/60 hover:bg-surface active:translate-y-[1px] active:scale-[0.98] transition-[border-color,background-color,transform] duration-state ease-press whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
                  >
                    {copy.hero.secondaryCta}
                  </a>
                </div>

                <p className="mt-3 text-xs sm:text-sm font-medium text-ink">
                  {copy.hero.setupCallNote}
                </p>
                <p className="mt-1.5 text-xs sm:text-sm text-muted">{copy.hero.pilotNote}</p>

                <ul className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-ink/90">
                  {copy.hero.trustItems.map((item) => (
                    <li key={item} className="inline-flex items-center gap-2">
                      <Check
                        className="h-4 w-4 text-accent shrink-0"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <BusinessTypeRotator
                  types={copy.problems.businessTypes.map((biz) => biz.type)}
                />
              </div>
            </div>
          </div>
        </section>

        <InteractiveDemo
          language={language}
          onLanguageChange={handleLanguageChange}
          copy={copy.demo}
          priceSheetOverride={liveSheet}
        />
        <ProblemsSection copy={copy.problems} />
        <HowItWorks copy={copy.howItWorks} />
        <PilotPricing copy={copy.pricing} onStartPilot={openLogin} />
      </main>

      {/* Footer */}
      <footer className="border-t border-line bg-surface py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 text-center space-y-4 text-sm text-muted">
          <p className="inline-flex flex-wrap items-center justify-center gap-2 font-medium text-ink">
            <MessageSquare
              className="h-4 w-4 text-accent shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{copy.footer.mainLine}</span>
          </p>
          <p className="flex flex-wrap items-center justify-center gap-2">
            <span>{copy.footer.madeBy}</span>
            <span className="text-muted" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() => setLegalDoc('privacy')}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 px-2 underline underline-offset-4 hover:text-accent active:scale-[0.98] transition-[color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded"
            >
              <FileSpreadsheet
                className="h-4 w-4 text-muted"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{copy.footer.privacy}</span>
            </button>
            <span className="text-muted" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() => setLegalDoc('terms')}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 px-2 underline underline-offset-4 hover:text-accent active:scale-[0.98] transition-[color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded"
            >
              <FileSpreadsheet
                className="h-4 w-4 text-muted"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{copy.footer.terms}</span>
            </button>
          </p>
          <p className="text-xs text-muted max-w-xl mx-auto leading-relaxed">
            {copy.footer.ownershipLine}
          </p>
        </div>
      </footer>

      <Suspense fallback={null}>
        <LegalModal doc={legalDoc} copy={copy.legal} onClose={() => setLegalDoc(null)} />
      </Suspense>

      <Suspense fallback={null}>
        <ChatWidget
          copy={copy.widget}
          language={language}
          onStartPilot={openLogin}
          priceSheet={liveSheet}
        />
      </Suspense>
    </div>
  );
}

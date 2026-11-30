import { Suspense, lazy, useEffect, useState } from 'react';
import { Check, FileSpreadsheet, Menu, X } from 'lucide-react';
import { BubbleGlyph } from './components/BubbleMark';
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
  // GT-258 Phase 2: the pre-login demo identity is sample data from the
  // dictionary, labeled as a sample in both languages, so it can never
  // be mistaken for a real account (it used to read as one).
  const [userEmail, setUserEmail] = useState(
    () => getCopy(readInitialLanguage()).demoIdentity.email,
  );
  const [businessName, setBusinessName] = useState(
    () => getCopy(readInitialLanguage()).demoIdentity.businessName,
  );
  const [signedIn, setSignedIn] = useState(false);
  const [liveSheet, setLiveSheet] = useState<PriceSheetItem[] | null>(null);
  const [legalDoc, setLegalDoc] = useState<'privacy' | 'terms' | null>(null);
  // GT-257 Phase 1: small-screen navigation. Below lg the desktop nav is
  // hidden, which used to remove every section link and Log in with no
  // replacement; this toggle opens them in a header panel instead.
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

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
        navCopy={copy.nav}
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
          navCopy={copy.nav}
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
        navCopy={copy.nav}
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
        {/* GT-242 masthead rule: a flat accent edge across the very top,
            the letterhead device that opens the page. */}
        <div aria-hidden="true" className="h-[3px] bg-accent" />
        {/* GT-257: the row wraps below lg instead of forcing nowrap from
            360px up. The added mobile menu button made the brand plus
            cluster wider than a 375px viewport, which pushed the cluster
            35px past the right edge; wrapping lets the cluster drop to a
            second line on small phones and changes nothing when it fits. */}
        <div className="mx-auto max-w-6xl px-3 min-[375px]:px-4 sm:px-6 py-1.5 flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 sm:gap-4">
          <a
            href="#top"
            className="min-h-[44px] inline-flex items-center gap-2.5 font-serif text-base min-[375px]:text-lg sm:text-xl font-semibold tracking-tight text-ink whitespace-nowrap shrink-0 hover:text-accent active:scale-[0.98] transition-[color,transform] duration-state ease-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded px-1"
          >
            <img
              src="/brand/icon-192.png"
              alt=""
              width={192}
              height={192}
              className="h-8 w-8 rounded-[10px] shrink-0 bg-white ring-1 ring-line shadow-[0_2px_8px_-2px_rgba(82,32,129,0.25)]"
            />
            {copy.nav.brand}
          </a>

          <nav
            aria-label={copy.nav.primaryAria}
            className="hidden lg:flex items-center gap-4 text-sm text-muted"
          >
            <a
              href="#demo"
              className="min-h-[44px] inline-flex items-center px-2 hover:text-accent link-underline active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded"
            >
              {copy.nav.demo}
            </a>
            <a
              href="#problems"
              className="min-h-[44px] inline-flex items-center px-2 hover:text-accent link-underline active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded"
            >
              {copy.nav.problems}
            </a>
            <a
              href="#how-it-works"
              className="min-h-[44px] inline-flex items-center px-2 hover:text-accent link-underline active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded"
            >
              {copy.nav.howItWorks}
            </a>
            <a
              href="#pricing"
              className="min-h-[44px] inline-flex items-center px-2 hover:text-accent link-underline active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded"
            >
              {copy.nav.pricing}
            </a>
            <button
              type="button"
              onClick={openLogin}
              className="min-h-[44px] min-w-[44px] inline-flex items-center px-2 hover:text-accent link-underline active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded"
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
              className="inline-flex items-center gap-1 rounded-full border border-line-control bg-canvas p-1"
              role="group"
              aria-label={copy.nav.languageAria}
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
              className="min-h-[44px] min-w-[44px] rounded-full bg-accent px-3 min-[375px]:px-4 sm:px-5 py-2.5 text-micro min-[375px]:text-xs sm:text-sm font-semibold text-accent-ink shadow-press hover:bg-accent-hover active:translate-y-[2px] active:shadow-press-active transition-[background-color,box-shadow,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              {copy.nav.startPilot}
            </button>

            <button
              type="button"
              onClick={() => setMobileNavOpen((current) => !current)}
              aria-expanded={mobileNavOpen}
              aria-controls="mobile-nav-panel"
              aria-label={copy.nav.menuLabel}
              className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-line-control bg-canvas text-ink hover:text-accent active:scale-[0.98] transition-[color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              {mobileNavOpen ? (
                <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Menu className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileNavOpen && (
          <nav
            id="mobile-nav-panel"
            aria-label={copy.nav.primaryAria}
            className="lg:hidden border-t border-line bg-surface px-4 py-2"
          >
            {[
              { href: '#demo', label: copy.nav.demo },
              { href: '#problems', label: copy.nav.problems },
              { href: '#how-it-works', label: copy.nav.howItWorks },
              { href: '#pricing', label: copy.nav.pricing },
            ].map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileNavOpen(false)}
                className="flex min-h-[44px] items-center border-b border-line/60 text-sm font-medium text-ink last:border-b-0 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
              >
                {item.label}
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileNavOpen(false);
                openLogin();
              }}
              className="flex min-h-[44px] w-full items-center text-left text-sm font-semibold text-accent cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
            >
              {signedIn ? (
                <span className="max-w-[240px] truncate">{businessName}</span>
              ) : (
                copy.nav.login
              )}
            </button>
          </nav>
        )}
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden py-6 sm:py-16 lg:py-24 bg-canvas">
          {/* Graded Hero Backdrop: cafe photo brightened into the white
              field. GT-239 re-grades the GT-238 stack for the white
              theme, and flattens it by owner order: no gradient paints
              anything anymore. The photo is brightened and warmed by the
              hero-photo-duotone filter chain in index.css (GT-242), then two flat
              tint layers (the mascot's blue, then its deep purple, each
              under a tenth strength) settle its edges into the palette.
              Two blurred flat tint discs (blue upper right, deep purple
              lower right) soften the right side. The two scrims are white now and stay last over the
              photo: the horizontal scrim runs 0.96 to 0.92 across the
              text column before opening to 0.15 at the right edge.
              Worst-case math for the text zone, a dark photo pixel under
              the 0.96 scrim, still lands within a few percent of white,
              where ink measures 17.00:1, muted 6.92:1, and accent
              5.90:1. The showcase cards are opaque, so no text sits
              directly on the photo. Two decorative elements close the
              stack: concentric flat brand arcs behind the showcase
              and a masked dot grid in the lower left corner, both pure
              CSS and SVG from the mascot's palette. Earlier stack history
              is in the GT-233, GT-237, and GT-238 job reports. */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden bg-surface"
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
              className="hero-photo-duotone h-full w-full object-cover object-center opacity-[0.9]"
            />
            <div className="absolute inset-0 bg-brand-blue opacity-[0.07]" />
            <div className="absolute inset-0 bg-brand-deep opacity-[0.06]" />
            {/* GT-242 duotone cast: one flat deep purple layer blended
                as pure color over the half-grayscaled photo, so the
                plate reads art-directed into the mascot's palette.
                GT-246: the cast steps down from 0.16 to 0.10 and both
                glow discs step down with it, so the photograph reads as
                a photograph again instead of purple fog; the scrims
                below are untouched, so the text zone math is unchanged. */}
            <div className="absolute inset-0 bg-brand-deep opacity-[0.10] mix-blend-color" />
            <div className="hero-glow-blue hero-glow-breathe absolute -top-32 right-[-10%] h-[480px] w-[480px] rounded-full opacity-40" />
            <div className="hero-glow-purple absolute bottom-[-20%] right-[22%] h-[420px] w-[420px] rounded-full opacity-30" />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(180deg, rgba(255, 255, 255, 0.55) 0%, rgba(255, 255, 255, 0.22) 44%, var(--color-canvas) 100%)',
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, rgba(255, 255, 255, 0.96) 0%, rgba(255, 255, 255, 0.92) 38%, rgba(255, 255, 255, 0.15) 100%)',
              }}
            />
            {/* GT-239 decorative arcs: concentric rings in flat strokes
                of the mascot's deep purple and blue, centered behind
                the showcase. SVG only, no image weight. */}
            <svg
              className="absolute -right-28 top-1/2 h-[580px] w-[580px] -translate-y-1/2 opacity-55"
              viewBox="0 0 200 200"
              fill="none"
            >
              <circle cx="100" cy="100" r="96" stroke="#522081" strokeOpacity="0.28" strokeWidth="1" />
              <circle cx="100" cy="100" r="76" stroke="#4459F4" strokeOpacity="0.42" strokeWidth="1.5" />
              <circle cx="100" cy="100" r="56" stroke="#522081" strokeOpacity="0.55" strokeWidth="2" />
            </svg>
            {/* GT-239 dot grid: quiet violet geometry dissolving into
                the lower left corner. */}
            <div
              className="dot-grid absolute bottom-0 left-0 h-44 w-72 opacity-60"
              style={{
                WebkitMaskImage:
                  'radial-gradient(closest-side at 0% 100%, black, transparent)',
                maskImage:
                  'radial-gradient(closest-side at 0% 100%, black, transparent)',
              }}
            />
          </div>

          <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
            {/* Phone: Headline -> Layered 2D Showcase (visible first screen) -> Details/CTAs. Desktop: 2-column split */}
            <div className="grid gap-y-6 lg:gap-y-6 gap-x-10 lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:items-start">
              {/* Headline block */}
              <div className="lg:col-span-5 lg:col-start-1 lg:row-start-1 text-left">
                {/* GT-242: the eyebrow loses its tracked all-caps chrome
                    and takes the product's own marker instead, the flat
                    bubble glyph beside the authored label. */}
                <p className="flex items-center gap-2 text-xs font-semibold text-accent">
                  <BubbleGlyph className="h-4 w-4 shrink-0" />
                  {copy.hero.eyebrow}
                </p>

                <h1 className="mt-4 text-display-lg sm:text-display-xl lg:text-display-hero font-semibold tracking-display text-ink">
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
                    className="min-h-[48px] min-w-[44px] rounded-full bg-accent px-8 py-3 text-base font-semibold text-accent-ink shadow-press hover:bg-accent-hover active:translate-y-[2px] active:shadow-press-active transition-[background-color,box-shadow,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
                  >
                    {copy.hero.primaryCta}
                  </button>
                  <a
                    href="#demo"
                    className="min-h-[48px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-line-control bg-card px-6 py-3 text-sm sm:text-base font-medium text-ink hover:border-accent/60 hover:bg-surface active:translate-y-[1px] active:scale-[0.98] transition-[border-color,background-color,transform] duration-state ease-press whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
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
      <footer className="border-t border-line bg-surface py-footer sm:py-footer-lg">
        {/* GT-242: the footer becomes a company colophon. Brand block on
            the left, legal links on the right, and a ruled bottom row
            carrying the credit and the ownership line. Same strings,
            editorial arrangement. */}
        <div className="mx-auto max-w-6xl px-4 sm:px-6 text-sm text-muted">
          <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-4">
              <div
                aria-hidden="true"
                className="h-[3px] w-24 rounded-full bg-accent"
              />
              <p className="flex items-center gap-3 font-medium text-ink">
                <img
                  src="/brand/icon-192.png"
                  alt=""
                  width={192}
                  height={192}
                  className="h-10 w-10 rounded-xl shrink-0 bg-white ring-1 ring-line shadow-[0_2px_8px_-2px_rgba(82,32,129,0.25)]"
                />
                <span className="font-serif text-lg">{copy.footer.mainLine}</span>
              </p>
              <p className="text-xs text-muted max-w-md leading-relaxed">
                {copy.footer.ownershipLine}
              </p>
            </div>
            <nav
              aria-label={copy.footer.legalAria}
              className="flex flex-wrap items-center gap-2 sm:justify-end"
            >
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
            </nav>
          </div>
          <p className="mt-10 border-t border-line pt-6 text-xs text-muted">
            {copy.footer.madeBy}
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

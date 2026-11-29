import { useEffect, useState } from 'react';
import { Check, FileSpreadsheet, MessageSquare } from 'lucide-react';
import { DashboardPage } from './components/DashboardPage';
import { HeroShowcase } from './components/HeroShowcase';
import { HowItWorks } from './components/HowItWorks';
import { InteractiveDemo } from './components/InteractiveDemo';
import { LegalModal } from './components/LegalModal';
import { LoginPage } from './components/LoginPage';
import { PilotPricing } from './components/PilotPricing';
import { ProblemsSection } from './components/ProblemsSection';
import { getCopy, type SiteLanguage } from './i18n/copy';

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
  const [legalDoc, setLegalDoc] = useState<'privacy' | 'terms' | null>(null);

  const copy = getCopy(language);

  useEffect(() => {
    document.documentElement.lang = language === 'tl' ? 'tl' : 'en';
  }, [language]);

  const handleLanguageChange = (nextLanguage: SiteLanguage) => {
    setLanguage(nextLanguage);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLanguage);
    } catch {
      // Ignore storage failures in restricted contexts
    }
  };

  const openLogin = () => {
    setView('login');
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  if (view === 'login') {
    return (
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
          setView('dashboard');
          window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
        }}
      />
    );
  }

  if (view === 'dashboard') {
    return (
      <DashboardPage
        copy={copy.dashboard}
        brand={copy.nav.brand}
        language={language}
        onLanguageChange={handleLanguageChange}
        userEmail={userEmail}
        businessName={businessName}
        onBackToSite={() => setView('landing')}
        onLogout={() => setView('landing')}
      />
    );
  }

  return (
    <div id="top" className="min-h-screen bg-[#0E0E10] text-[#F5F1E8]">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 border-b border-[#2C2C33] bg-[#1A1A1F]/92 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-3 min-[375px]:px-4 sm:px-6 py-2.5 flex flex-wrap min-[360px]:flex-nowrap items-center justify-between gap-2 sm:gap-4">
          <a
            href="#top"
            className="min-h-[44px] inline-flex items-center font-serif text-base min-[375px]:text-lg sm:text-xl font-semibold tracking-tight text-[#F5F1E8] whitespace-nowrap shrink-0 hover:text-[#D4AF6A] active:scale-[0.98] transition-[color,transform] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A1A1F] rounded px-1"
          >
            {copy.nav.brand}
          </a>

          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-4 text-sm text-[#8E8B80]"
          >
            <a
              href="#demo"
              className="min-h-[44px] inline-flex items-center px-2 hover:text-[#D4AF6A] hover:underline underline-offset-4 active:scale-[0.98] transition-[color,transform] duration-200 ease-out whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A1A1F] rounded"
            >
              {copy.nav.demo}
            </a>
            <a
              href="#problems"
              className="min-h-[44px] inline-flex items-center px-2 hover:text-[#D4AF6A] hover:underline underline-offset-4 active:scale-[0.98] transition-[color,transform] duration-200 ease-out whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A1A1F] rounded"
            >
              {copy.nav.problems}
            </a>
            <a
              href="#how-it-works"
              className="min-h-[44px] inline-flex items-center px-2 hover:text-[#D4AF6A] hover:underline underline-offset-4 active:scale-[0.98] transition-[color,transform] duration-200 ease-out whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A1A1F] rounded"
            >
              {copy.nav.howItWorks}
            </a>
            <a
              href="#pricing"
              className="min-h-[44px] inline-flex items-center px-2 hover:text-[#D4AF6A] hover:underline underline-offset-4 active:scale-[0.98] transition-[color,transform] duration-200 ease-out whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A1A1F] rounded"
            >
              {copy.nav.pricing}
            </a>
            <button
              type="button"
              onClick={openLogin}
              className="min-h-[44px] min-w-[44px] inline-flex items-center px-2 hover:text-[#D4AF6A] hover:underline underline-offset-4 active:scale-[0.98] transition-[color,transform] duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A1A1F] rounded"
            >
              {copy.nav.login}
            </button>
          </nav>

          <div className="flex items-center gap-1.5 min-[375px]:gap-2 sm:gap-3 shrink-0">
            <div
              className="inline-flex items-center gap-1 rounded-full border border-[#2C2C33] bg-[#0E0E10] p-1"
              role="group"
              aria-label="Site language"
              data-testid="site-language-toggle"
            >
              <button
                type="button"
                onClick={() => handleLanguageChange('en')}
                aria-pressed={language === 'en'}
                className={`min-h-[44px] min-w-[44px] rounded-full px-2.5 sm:px-3 py-2 text-xs font-semibold active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] ${
                  language === 'en'
                    ? 'border border-[#D4AF6A]/65 bg-[#232329] text-[#D4AF6A]'
                    : 'border border-transparent text-[#8E8B80] hover:text-[#F5F1E8]'
                }`}
              >
                <span className="sm:hidden">EN</span>
                <span className="hidden sm:inline">{copy.nav.langLabelEn}</span>
              </button>
              <button
                type="button"
                onClick={() => handleLanguageChange('tl')}
                aria-pressed={language === 'tl'}
                className={`min-h-[44px] min-w-[44px] rounded-full px-2.5 sm:px-3 py-2 text-xs font-semibold active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] ${
                  language === 'tl'
                    ? 'border border-[#D4AF6A]/65 bg-[#232329] text-[#D4AF6A]'
                    : 'border border-transparent text-[#8E8B80] hover:text-[#F5F1E8]'
                }`}
              >
                <span className="sm:hidden">TL</span>
                <span className="hidden sm:inline">{copy.nav.langLabelTl}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={openLogin}
              className="min-h-[44px] min-w-[44px] rounded-full bg-[#D4AF6A] px-3 min-[375px]:px-4 sm:px-5 py-2.5 text-[11px] min-[375px]:text-xs sm:text-sm font-semibold text-[#141310] hover:bg-[#E2C182] active:translate-y-[1px] active:scale-[0.98] transition-[background-color,transform] duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A1A1F]"
            >
              {copy.nav.startPilot}
            </button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden py-6 sm:py-16 lg:py-24 bg-[#0E0E10]">
          {/* Graded Hero Backdrop: cafe photo graded into deep warm obsidian with quiet highlight tone + readability scrim */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden bg-gradient-to-br from-[#1A1A1F] via-[#0E0E10] to-[#232329]"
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
              className="h-full w-full object-cover object-center opacity-[0.32] grayscale-[60%] sepia-[22%] contrast-[1.1] brightness-[0.78]"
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
                  'linear-gradient(180deg, rgba(14, 14, 16, 0.8) 0%, rgba(14, 14, 16, 0.58) 44%, #0E0E10 100%)',
              }}
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, rgba(14, 14, 16, 0.94) 0%, rgba(14, 14, 16, 0.78) 54%, rgba(14, 14, 16, 0.84) 100%)',
              }}
            />
          </div>

          <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6">
            {/* Phone: Headline -> Layered 2D Showcase (visible first screen) -> Details/CTAs. Desktop: 2-column split */}
            <div className="grid gap-y-6 lg:gap-y-6 gap-x-10 lg:grid-cols-12 lg:grid-rows-[auto_1fr] lg:items-start">
              {/* Headline block */}
              <div className="lg:col-span-5 lg:col-start-1 lg:row-start-1 text-left">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4AF6A]">
                  {copy.hero.eyebrow}
                </p>

                <h1 className="mt-3 text-[3rem] sm:text-[3.5rem] lg:text-[3.75rem] font-semibold leading-[1.04] tracking-[-0.035em] text-[#F5F1E8]">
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
                <p className="text-base sm:text-lg leading-relaxed text-[#F5F1E8]/90">
                  {copy.hero.subtext}
                </p>

                <p className="mt-4 text-base font-medium text-[#F5F1E8]">{copy.hero.localLine}</p>

                <p className="mt-2 text-sm text-[#8E8B80]">{copy.hero.audienceLine}</p>

                <div className="mt-6 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={openLogin}
                    className="min-h-[48px] min-w-[44px] rounded-full bg-[#D4AF6A] px-8 py-3 text-base font-semibold text-[#141310] hover:bg-[#E2C182] active:translate-y-[1px] active:scale-[0.98] transition-[background-color,transform] duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E0E10]"
                  >
                    {copy.hero.primaryCta}
                  </button>
                  <a
                    href="#demo"
                    className="min-h-[48px] min-w-[44px] inline-flex items-center justify-center rounded-full border border-[#2C2C33] bg-[#232329] px-6 py-3 text-sm sm:text-base font-medium text-[#F5F1E8] hover:border-[#D4AF6A]/60 hover:bg-[#1A1A1F] active:translate-y-[1px] active:scale-[0.98] transition-[border-color,background-color,transform] duration-200 ease-out whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0E0E10]"
                  >
                    {copy.hero.secondaryCta}
                  </a>
                </div>

                <p className="mt-3 text-xs sm:text-sm font-medium text-[#F5F1E8]">
                  {copy.hero.setupCallNote}
                </p>
                <p className="mt-1.5 text-xs sm:text-sm text-[#8E8B80]">{copy.hero.pilotNote}</p>

                <ul className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#F5F1E8]/90">
                  {copy.hero.trustItems.map((item) => (
                    <li key={item} className="inline-flex items-center gap-2">
                      <Check
                        className="h-4 w-4 text-[#D4AF6A] shrink-0"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        <InteractiveDemo
          language={language}
          onLanguageChange={handleLanguageChange}
          copy={copy.demo}
        />
        <ProblemsSection copy={copy.problems} />
        <HowItWorks copy={copy.howItWorks} />
        <PilotPricing copy={copy.pricing} onStartPilot={openLogin} />
      </main>

      {/* Footer */}
      <footer className="border-t border-[#2C2C33] bg-[#1A1A1F] py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 text-center space-y-4 text-sm text-[#8E8B80]">
          <p className="inline-flex flex-wrap items-center justify-center gap-2 font-medium text-[#F5F1E8]">
            <MessageSquare
              className="h-4 w-4 text-[#D4AF6A] shrink-0"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>{copy.footer.mainLine}</span>
          </p>
          <p className="flex flex-wrap items-center justify-center gap-2">
            <span>{copy.footer.madeBy}</span>
            <span className="text-[#8E8B80]" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() => setLegalDoc('privacy')}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 px-2 underline underline-offset-4 hover:text-[#D4AF6A] active:scale-[0.98] transition-[color,transform] duration-200 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A1A1F] rounded"
            >
              <FileSpreadsheet
                className="h-4 w-4 text-[#8E8B80]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{copy.footer.privacy}</span>
            </button>
            <span className="text-[#8E8B80]" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() => setLegalDoc('terms')}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 px-2 underline underline-offset-4 hover:text-[#D4AF6A] active:scale-[0.98] transition-[color,transform] duration-200 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A1A1F] rounded"
            >
              <FileSpreadsheet
                className="h-4 w-4 text-[#8E8B80]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{copy.footer.terms}</span>
            </button>
          </p>
          <p className="text-xs text-[#8E8B80] max-w-xl mx-auto leading-relaxed">
            {copy.footer.ownershipLine}
          </p>
        </div>
      </footer>

      <LegalModal doc={legalDoc} copy={copy.legal} onClose={() => setLegalDoc(null)} />
    </div>
  );
}

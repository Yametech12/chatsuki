import { useState } from 'react';
import { ArrowLeft, Bell, Calendar, CheckCircle2, LogOut, MessageSquare } from 'lucide-react';
import type { SiteCopy, SiteLanguage } from '../i18n/copy';
import {
  canConfirmPilot,
  countConnectedAccounts,
  type DashboardConnections,
} from '../utils/demoBot';

interface DashboardPageProps {
  copy: SiteCopy['dashboard'];
  brand: string;
  language: SiteLanguage;
  onLanguageChange: (language: SiteLanguage) => void;
  userEmail: string;
  businessName: string;
  onBackToSite: () => void;
  onLogout: () => void;
}

export function DashboardPage({
  copy,
  brand,
  language,
  onLanguageChange,
  userEmail,
  businessName,
  onBackToSite,
  onLogout,
}: DashboardPageProps) {
  const [connections, setConnections] = useState<DashboardConnections>({
    facebook: false,
    google: true,
    telegram: false,
  });
  const [facebookPageName, setFacebookPageName] = useState(businessName);
  const [telegramHandle, setTelegramHandle] = useState('@kapekalma_owner');
  const [priceListNote, setPriceListNote] = useState('');
  const [pilotConfirmed, setPilotConfirmed] = useState(false);

  const connectedCount = countConnectedAccounts(connections);
  const ready = canConfirmPilot(connections);

  const toggleConnection = (key: keyof DashboardConnections) => {
    setConnections((prev) => ({ ...prev, [key]: !prev[key] }));
    setPilotConfirmed(false);
  };

  return (
    <div className="min-h-screen bg-[#0E0E10] text-[#F5F1E8] flex flex-col">
      <header className="border-b border-[#2C2C33] bg-[#1A1A1F]/92 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-3 min-[375px]:px-4 sm:px-6 py-3 flex flex-wrap min-[360px]:flex-nowrap items-center justify-between gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onBackToSite}
            className="min-h-[44px] inline-flex items-center font-serif text-base min-[375px]:text-lg font-semibold tracking-tight text-[#F5F1E8] hover:text-[#D4AF6A] active:scale-[0.98] transition-[color,transform] duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A1A1F] rounded px-1"
          >
            {brand}
          </button>

          <div className="flex items-center gap-1.5 sm:gap-3 text-sm">
            <span className="hidden md:inline text-[#8E8B80] truncate max-w-[200px]">
              {userEmail}
            </span>

            <div
              className="inline-flex items-center gap-1 rounded-full border border-[#2C2C33] bg-[#0E0E10] p-1"
              role="group"
              aria-label="Site language"
              data-testid="dashboard-language-toggle"
            >
              <button
                type="button"
                onClick={() => onLanguageChange('en')}
                aria-pressed={language === 'en'}
                className={`min-h-[44px] min-w-[44px] rounded-full px-2.5 sm:px-3 py-2 text-xs font-semibold active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] ${
                  language === 'en'
                    ? 'border border-[#D4AF6A]/65 bg-[#232329] text-[#D4AF6A]'
                    : 'border border-transparent text-[#8E8B80] hover:text-[#F5F1E8]'
                }`}
              >
                <span className="sm:hidden">EN</span>
                <span className="hidden sm:inline">English</span>
              </button>
              <button
                type="button"
                onClick={() => onLanguageChange('tl')}
                aria-pressed={language === 'tl'}
                className={`min-h-[44px] min-w-[44px] rounded-full px-2.5 sm:px-3 py-2 text-xs font-semibold active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] ${
                  language === 'tl'
                    ? 'border border-[#D4AF6A]/65 bg-[#232329] text-[#D4AF6A]'
                    : 'border border-transparent text-[#8E8B80] hover:text-[#F5F1E8]'
                }`}
              >
                <span className="sm:hidden">TL</span>
                <span className="hidden sm:inline">Tagalog</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onBackToSite}
              className="min-h-[44px] min-w-[44px] inline-flex items-center gap-1.5 px-2 text-xs sm:text-sm font-medium text-[#8E8B80] hover:text-[#D4AF6A] active:scale-[0.98] transition-[color,transform] duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A1A1F] rounded"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden min-[375px]:inline">{copy.backToSite}</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              aria-label={copy.logout}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 rounded-full border border-[#2C2C33] px-3 py-2 text-xs font-medium text-[#8E8B80] hover:border-[#D4AF6A]/60 hover:text-[#F5F1E8] active:scale-[0.98] transition-[border-color,color,transform] duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A1A1F]"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">{copy.logout}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-8 border-b border-[#2C2C33]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#8E8B80]">
              {copy.eyebrow}
            </p>
            <h1 className="mt-2 text-3xl sm:text-4xl font-semibold text-[#F5F1E8]">
              {copy.heading}
            </h1>
            <p className="mt-2 text-sm sm:text-base text-[#8E8B80]">
              {businessName} · {copy.subtitleSuffix}
            </p>
          </div>

          <div className="text-left lg:text-right">
            <p className="font-mono text-sm font-semibold tabular-nums text-[#D4AF6A]">
              {connectedCount} {copy.connectedCounterSuffix}
            </p>
            <p className="mt-1 text-xs text-[#8E8B80]">{copy.ownershipHint}</p>
          </div>
        </div>

        <div className="mt-8 grid gap-6 lg:gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left column: 3 sequential account connection rows */}
          <div className="lg:col-span-7 space-y-6">
            {/* 1. Facebook Page */}
            <article className="rounded-3xl border border-[#2C2C33] bg-[#232329] p-6 sm:p-8 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.65)] transition-[border-color] duration-200 ease-out hover:border-[#D4AF6A]/35">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3.5 min-w-0">
                  <span
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-[#1A1A1F] transition-colors duration-200 ease-out ${
                      connections.facebook
                        ? 'border-[#D4AF6A]/45 text-[#D4AF6A]'
                        : 'border-[#2C2C33] text-[#8E8B80]'
                    }`}
                  >
                    <MessageSquare className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-[#F5F1E8]">
                        {copy.cards.facebook.title}
                      </h2>
                      <span
                        className={`text-xs font-semibold ${
                          connections.facebook ? 'text-[#D4AF6A]' : 'text-[#8E8B80]'
                        }`}
                      >
                        · {connections.facebook ? copy.connectedBadge : copy.notConnectedBadge}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-[#8E8B80]">
                      {copy.cards.facebook.body}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1 min-w-0">
                  <label htmlFor="fb-page-input" className="block text-xs font-medium text-[#8E8B80]">
                    {copy.cards.facebook.inputLabel}
                  </label>
                  <input
                    id="fb-page-input"
                    type="text"
                    value={facebookPageName}
                    onChange={(e) => setFacebookPageName(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#2C2C33] bg-[#0E0E10] px-3 py-2 text-sm text-[#F5F1E8] focus:border-[#D4AF6A] focus:outline-none transition-colors duration-200 ease-out"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => toggleConnection('facebook')}
                  className={`min-h-[44px] min-w-[44px] rounded-full px-5 py-2.5 text-xs font-semibold active:translate-y-[1px] active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#232329] ${
                    connections.facebook
                      ? 'border border-[#2C2C33] bg-[#1A1A1F] text-[#F5F1E8] hover:border-[#D4AF6A]/60 hover:bg-[#0E0E10]'
                      : 'bg-[#D4AF6A] text-[#141310] hover:bg-[#E2C182]'
                  }`}
                >
                  {connections.facebook
                    ? copy.cards.facebook.disconnectBtn
                    : copy.cards.facebook.connectBtn}
                </button>
              </div>
            </article>

            {/* 2. Google Calendar & Sheet */}
            <article className="rounded-3xl border border-[#2C2C33] bg-[#232329] p-6 sm:p-8 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.65)] transition-[border-color] duration-200 ease-out hover:border-[#D4AF6A]/35">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <span
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-[#1A1A1F] transition-colors duration-200 ease-out ${
                      connections.google
                        ? 'border-[#D4AF6A]/45 text-[#D4AF6A]'
                        : 'border-[#2C2C33] text-[#8E8B80]'
                    }`}
                  >
                    <Calendar className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-[#F5F1E8]">
                        {copy.cards.google.title}
                      </h2>
                      <span
                        className={`text-xs font-semibold ${
                          connections.google ? 'text-[#D4AF6A]' : 'text-[#8E8B80]'
                        }`}
                      >
                        · {connections.google ? copy.connectedBadge : copy.notConnectedBadge}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-[#8E8B80]">
                      {copy.cards.google.body}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="flex-1 min-w-0 rounded-xl border border-[#2C2C33] bg-[#0E0E10] px-3 py-3 text-xs text-[#F5F1E8] truncate">
                  {userEmail}
                </p>

                <button
                  type="button"
                  onClick={() => toggleConnection('google')}
                  className={`min-h-[44px] min-w-[44px] rounded-full px-5 py-2.5 text-xs font-semibold active:translate-y-[1px] active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#232329] ${
                    connections.google
                      ? 'border border-[#2C2C33] bg-[#1A1A1F] text-[#F5F1E8] hover:border-[#D4AF6A]/60 hover:bg-[#0E0E10]'
                      : 'bg-[#D4AF6A] text-[#141310] hover:bg-[#E2C182]'
                  }`}
                >
                  {connections.google ? copy.cards.google.disconnectBtn : copy.cards.google.connectBtn}
                </button>
              </div>
            </article>

            {/* 3. Telegram Alerts */}
            <article className="rounded-3xl border border-[#2C2C33] bg-[#232329] p-6 sm:p-8 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.65)] transition-[border-color] duration-200 ease-out hover:border-[#D4AF6A]/35">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3.5 min-w-0">
                  <span
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-[#1A1A1F] transition-colors duration-200 ease-out ${
                      connections.telegram
                        ? 'border-[#D4AF6A]/45 text-[#D4AF6A]'
                        : 'border-[#2C2C33] text-[#8E8B80]'
                    }`}
                  >
                    <Bell className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-[#F5F1E8]">
                        {copy.cards.telegram.title}
                      </h2>
                      <span
                        className={`text-xs font-semibold ${
                          connections.telegram ? 'text-[#D4AF6A]' : 'text-[#8E8B80]'
                        }`}
                      >
                        · {connections.telegram ? copy.connectedBadge : copy.notConnectedBadge}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-[#8E8B80]">
                      {copy.cards.telegram.body}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1 min-w-0">
                  <label htmlFor="tg-handle-input" className="block text-xs font-medium text-[#8E8B80]">
                    {copy.cards.telegram.inputLabel}
                  </label>
                  <input
                    id="tg-handle-input"
                    type="text"
                    value={telegramHandle}
                    onChange={(e) => setTelegramHandle(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#2C2C33] bg-[#0E0E10] px-3 py-2 text-sm text-[#F5F1E8] focus:border-[#D4AF6A] focus:outline-none transition-colors duration-200 ease-out"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => toggleConnection('telegram')}
                  className={`min-h-[44px] min-w-[44px] rounded-full px-5 py-2.5 text-xs font-semibold active:translate-y-[1px] active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-200 ease-out whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#232329] ${
                    connections.telegram
                      ? 'border border-[#2C2C33] bg-[#1A1A1F] text-[#F5F1E8] hover:border-[#D4AF6A]/60 hover:bg-[#0E0E10]'
                      : 'bg-[#D4AF6A] text-[#141310] hover:bg-[#E2C182]'
                  }`}
                >
                  {connections.telegram
                    ? copy.cards.telegram.disconnectBtn
                    : copy.cards.telegram.connectBtn}
                </button>
              </div>
            </article>
          </div>

          {/* Right column: Share price list & Confirm Pilot */}
          <aside className="lg:col-span-5 rounded-3xl border border-[#2C2C33] bg-[#232329] p-6 sm:p-8 space-y-6 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.65)] transition-[border-color] duration-200 ease-out hover:border-[#D4AF6A]/35">
            <div className="space-y-3">
              <h2 className="text-xl font-semibold text-[#F5F1E8]">{copy.shareHeading}</h2>
              <p className="text-sm text-[#8E8B80]">{copy.shareBody}</p>
              <textarea
                rows={4}
                value={priceListNote}
                onChange={(e) => setPriceListNote(e.target.value)}
                placeholder={copy.sharePlaceholder}
                aria-label={copy.shareAria}
                className="w-full rounded-2xl border border-[#2C2C33] bg-[#0E0E10] px-4 py-3 text-sm text-[#F5F1E8] placeholder:text-[#8E8B80] focus:border-[#D4AF6A] focus:outline-none transition-colors duration-200 ease-out"
              />
            </div>

            <div className="rounded-2xl border border-[#2C2C33] bg-[#1A1A1F] p-6">
              <p className="font-mono text-xs font-semibold text-[#D4AF6A]">{copy.pilotBadge}</p>
              <p className="mt-2 text-sm text-[#F5F1E8] tabular-nums">{copy.depositNote}</p>

              {pilotConfirmed ? (
                <div
                  className="mt-5 rounded-2xl border border-[#D4AF6A]/40 bg-[#0E0E10] p-4 text-sm text-[#F5F1E8]"
                  data-testid="pilot-confirmed-banner"
                >
                  <div className="flex items-center gap-2 font-semibold text-[#D4AF6A]">
                    <CheckCircle2
                      className="h-4 w-4 shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    {copy.confirmedTitle}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-[#8E8B80]">
                    {copy.confirmedBodyPrefix} {userEmail} {copy.confirmedBodySuffix}
                  </p>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={!ready}
                    onClick={() => setPilotConfirmed(true)}
                    className={`mt-5 min-h-[48px] w-full rounded-full px-5 py-3 text-sm font-semibold transition-[background-color,border-color,color,transform] duration-200 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D4AF6A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#1A1A1F] ${
                      ready
                        ? 'bg-[#D4AF6A] text-[#141310] hover:bg-[#E2C182] active:translate-y-[1px] active:scale-[0.98] cursor-pointer'
                        : 'border border-[#2C2C33] bg-[#0E0E10] text-[#8E8B80] cursor-not-allowed'
                    }`}
                  >
                    {copy.confirmBtn}
                  </button>
                  <p className="mt-3 text-xs text-[#8E8B80]">
                    {ready
                      ? copy.readyNote
                      : `${copy.incompletePrefix}${connectedCount}${copy.incompleteSuffix}`}
                  </p>
                </>
              )}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

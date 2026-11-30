import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Bell, Calendar, CheckCircle2, LogOut, MessageSquare } from 'lucide-react';
import type { SiteCopy, SiteLanguage } from '../i18n/copy';
import {
  canConfirmPilot,
  countConnectedAccounts,
  type DashboardConnections,
} from '../utils/demoBot';
import { isSupabaseConfigured, supabaseClient } from '../lib/supabaseClient';
import { getSession } from '../lib/auth';
import { RealDashboard } from './dashboard/RealDashboard';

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

  // GT-234 Phase C: real mode only when Supabase is configured AND a real
  // session exists. Signed out, unconfigured, or the demo sign-in all keep
  // the demo behavior below exactly as it was.
  const [mode, setMode] = useState<'checking' | 'demo' | 'real'>(
    isSupabaseConfigured && supabaseClient ? 'checking' : 'demo',
  );
  const [realUserId, setRealUserId] = useState<string | null>(null);
  const [realBusinessName, setRealBusinessName] = useState<string | null>(null);
  const [realConnectedCount, setRealConnectedCount] = useState(0);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabaseClient) return;
    let cancelled = false;
    getSession()
      .then((session) => {
        if (cancelled) return;
        if (session?.user?.id) {
          setRealUserId(session.user.id);
          setMode('real');
        } else {
          setMode('demo');
        }
      })
      .catch(() => {
        if (!cancelled) setMode('demo');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleRealBusinessName = useCallback((name: string) => {
    setRealBusinessName(name);
  }, []);
  const handleRealConnectedCount = useCallback((count: number) => {
    setRealConnectedCount(count);
  }, []);

  const connectedCount = countConnectedAccounts(connections);
  const ready = canConfirmPilot(connections);
  const headerConnectedCount = mode === 'real' ? realConnectedCount : connectedCount;
  const headerBusinessName = mode === 'real' && realBusinessName ? realBusinessName : businessName;

  const toggleConnection = (key: keyof DashboardConnections) => {
    setConnections((prev) => ({ ...prev, [key]: !prev[key] }));
    setPilotConfirmed(false);
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <header className="border-b border-line bg-surface/92 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-3 min-[375px]:px-4 sm:px-6 py-3 flex flex-wrap min-[360px]:flex-nowrap items-center justify-between gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onBackToSite}
            className="min-h-[44px] inline-flex items-center gap-2.5 font-serif text-base min-[375px]:text-lg font-semibold tracking-tight text-ink hover:text-accent active:scale-[0.98] transition-[color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded px-1"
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

          <div className="flex items-center gap-1.5 sm:gap-3 text-sm">
            <span className="hidden md:inline text-muted truncate max-w-[200px]">
              {userEmail}
            </span>

            <div
              className="inline-flex items-center gap-1 rounded-full border border-line bg-canvas p-1"
              role="group"
              aria-label="Site language"
              data-testid="dashboard-language-toggle"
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
                <span className="hidden sm:inline">English</span>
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
                <span className="hidden sm:inline">Tagalog</span>
              </button>
            </div>

            <button
              type="button"
              onClick={onBackToSite}
              className="min-h-[44px] min-w-[44px] inline-flex items-center gap-1.5 px-2 text-xs sm:text-sm font-medium text-muted hover:text-accent active:scale-[0.98] transition-[color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded"
            >
              <ArrowLeft className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden min-[375px]:inline">{copy.backToSite}</span>
            </button>

            <button
              type="button"
              onClick={onLogout}
              aria-label={copy.logout}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 rounded-full border border-line px-3 py-2 text-xs font-medium text-muted hover:border-accent/60 hover:text-ink active:scale-[0.98] transition-[border-color,color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">{copy.logout}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-12 sm:py-16">
        <div className="flex flex-wrap items-end justify-between gap-4 pb-8 border-b border-line">
          <div>
            <p className="text-xs font-semibold uppercase tracking-eyebrow text-muted">
              {copy.eyebrow}
            </p>
            <h1 className="mt-2 text-3xl sm:text-4xl font-semibold text-ink">
              {copy.heading}
            </h1>
            <p className="mt-2 text-sm sm:text-base text-muted">
              {headerBusinessName} · {copy.subtitleSuffix}
            </p>
          </div>

          <div className="text-left lg:text-right">
            <p className="font-mono text-sm font-semibold tabular-nums text-accent">
              {headerConnectedCount} {copy.connectedCounterSuffix}
            </p>
            <p className="mt-1 text-xs text-muted">{copy.ownershipHint}</p>
          </div>
        </div>

        {mode === 'checking' && <p className="mt-8 text-sm text-muted">{copy.real.loading}</p>}

        {mode === 'real' && realUserId && supabaseClient && (
          <div className="mt-8">
            <RealDashboard
              copy={copy}
              client={supabaseClient}
              userId={realUserId}
              userEmail={userEmail}
              onBusinessName={handleRealBusinessName}
              onConnectedCount={handleRealConnectedCount}
            />
          </div>
        )}

        {mode === 'demo' && (
        <div className="mt-8 grid gap-6 lg:gap-8 lg:grid-cols-12 lg:items-start">
          {/* Left column: 3 sequential account connection rows */}
          <div className="lg:col-span-7 space-y-6">
            {/* 1. Facebook Page */}
            <article className="rounded-3xl border border-line bg-card p-6 sm:p-8 shadow-[0_20px_50px_-16px_rgba(82,32,129,0.14)] transition-[border-color] duration-state ease-press hover:border-accent/35">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3.5 min-w-0">
                  <span
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-surface transition-colors duration-state ease-press ${
                      connections.facebook
                        ? 'border-accent/45 text-accent'
                        : 'border-line text-muted'
                    }`}
                  >
                    <MessageSquare className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-ink">
                        {copy.cards.facebook.title}
                      </h2>
                      <span
                        className={`text-xs font-semibold ${
                          connections.facebook ? 'text-accent' : 'text-muted'
                        }`}
                      >
                        · {connections.facebook ? copy.connectedBadge : copy.notConnectedBadge}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-muted">
                      {copy.cards.facebook.body}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1 min-w-0">
                  <label htmlFor="fb-page-input" className="block text-xs font-medium text-muted">
                    {copy.cards.facebook.inputLabel}
                  </label>
                  <input
                    id="fb-page-input"
                    type="text"
                    value={facebookPageName}
                    onChange={(e) => setFacebookPageName(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none transition-colors duration-state ease-press"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => toggleConnection('facebook')}
                  className={`min-h-[44px] min-w-[44px] rounded-full px-5 py-2.5 text-xs font-semibold active:translate-y-[1px] active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card ${
                    connections.facebook
                      ? 'border border-line bg-surface text-ink hover:border-accent/60 hover:bg-canvas'
                      : 'bg-accent text-accent-ink hover:bg-accent-hover'
                  }`}
                >
                  {connections.facebook
                    ? copy.cards.facebook.disconnectBtn
                    : copy.cards.facebook.connectBtn}
                </button>
              </div>
            </article>

            {/* 2. Google Calendar & Sheet */}
            <article className="rounded-3xl border border-line bg-card p-6 sm:p-8 shadow-[0_20px_50px_-16px_rgba(82,32,129,0.14)] transition-[border-color] duration-state ease-press hover:border-accent/35">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <span
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-surface transition-colors duration-state ease-press ${
                      connections.google
                        ? 'border-accent/45 text-accent'
                        : 'border-line text-muted'
                    }`}
                  >
                    <Calendar className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-ink">
                        {copy.cards.google.title}
                      </h2>
                      <span
                        className={`text-xs font-semibold ${
                          connections.google ? 'text-accent' : 'text-muted'
                        }`}
                      >
                        · {connections.google ? copy.connectedBadge : copy.notConnectedBadge}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-muted">
                      {copy.cards.google.body}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="flex-1 min-w-0 rounded-xl border border-line bg-canvas px-3 py-3 text-xs text-ink truncate">
                  {userEmail}
                </p>

                <button
                  type="button"
                  onClick={() => toggleConnection('google')}
                  className={`min-h-[44px] min-w-[44px] rounded-full px-5 py-2.5 text-xs font-semibold active:translate-y-[1px] active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card ${
                    connections.google
                      ? 'border border-line bg-surface text-ink hover:border-accent/60 hover:bg-canvas'
                      : 'bg-accent text-accent-ink hover:bg-accent-hover'
                  }`}
                >
                  {connections.google ? copy.cards.google.disconnectBtn : copy.cards.google.connectBtn}
                </button>
              </div>
            </article>

            {/* 3. Telegram Alerts */}
            <article className="rounded-3xl border border-line bg-card p-6 sm:p-8 shadow-[0_20px_50px_-16px_rgba(82,32,129,0.14)] transition-[border-color] duration-state ease-press hover:border-accent/35">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-3.5 min-w-0">
                  <span
                    className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-surface transition-colors duration-state ease-press ${
                      connections.telegram
                        ? 'border-accent/45 text-accent'
                        : 'border-line text-muted'
                    }`}
                  >
                    <Bell className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-ink">
                        {copy.cards.telegram.title}
                      </h2>
                      <span
                        className={`text-xs font-semibold ${
                          connections.telegram ? 'text-accent' : 'text-muted'
                        }`}
                      >
                        · {connections.telegram ? copy.connectedBadge : copy.notConnectedBadge}
                      </span>
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-muted">
                      {copy.cards.telegram.body}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1 min-w-0">
                  <label htmlFor="tg-handle-input" className="block text-xs font-medium text-muted">
                    {copy.cards.telegram.inputLabel}
                  </label>
                  <input
                    id="tg-handle-input"
                    type="text"
                    value={telegramHandle}
                    onChange={(e) => setTelegramHandle(e.target.value)}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none transition-colors duration-state ease-press"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => toggleConnection('telegram')}
                  className={`min-h-[44px] min-w-[44px] rounded-full px-5 py-2.5 text-xs font-semibold active:translate-y-[1px] active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card ${
                    connections.telegram
                      ? 'border border-line bg-surface text-ink hover:border-accent/60 hover:bg-canvas'
                      : 'bg-accent text-accent-ink hover:bg-accent-hover'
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
          <aside className="lg:col-span-5 rounded-3xl border border-line bg-card p-6 sm:p-8 space-y-6 shadow-[0_20px_50px_-16px_rgba(82,32,129,0.14)] transition-[border-color] duration-state ease-press hover:border-accent/35">
            <div className="space-y-3">
              <h2 className="text-xl font-semibold text-ink">{copy.shareHeading}</h2>
              <p className="text-sm text-muted">{copy.shareBody}</p>
              <textarea
                rows={4}
                value={priceListNote}
                onChange={(e) => setPriceListNote(e.target.value)}
                placeholder={copy.sharePlaceholder}
                aria-label={copy.shareAria}
                className="w-full rounded-2xl border border-line bg-canvas px-4 py-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none transition-colors duration-state ease-press"
              />
            </div>

            <div className="rounded-2xl border border-line bg-surface p-6">
              <p className="font-mono text-xs font-semibold text-accent">{copy.pilotBadge}</p>
              <p className="mt-2 text-sm text-ink tabular-nums">{copy.depositNote}</p>

              {pilotConfirmed ? (
                <div
                  className="mt-5 rounded-2xl border border-accent/40 bg-canvas p-4 text-sm text-ink"
                  data-testid="pilot-confirmed-banner"
                >
                  <div className="flex items-center gap-2 font-semibold text-accent">
                    <CheckCircle2
                      className="h-4 w-4 shrink-0"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    {copy.confirmedTitle}
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted">
                    {copy.confirmedBodyPrefix} {userEmail} {copy.confirmedBodySuffix}
                  </p>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={!ready}
                    onClick={() => setPilotConfirmed(true)}
                    className={`mt-5 min-h-[48px] w-full rounded-full px-5 py-3 text-sm font-semibold transition-[background-color,border-color,color,transform] duration-state ease-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface ${
                      ready
                        ? 'bg-accent text-accent-ink hover:bg-accent-hover active:translate-y-[1px] active:scale-[0.98] cursor-pointer'
                        : 'border border-line bg-canvas text-muted cursor-not-allowed'
                    }`}
                  >
                    {copy.confirmBtn}
                  </button>
                  <p className="mt-3 text-xs text-muted">
                    {ready
                      ? copy.readyNote
                      : `${copy.incompletePrefix}${connectedCount}${copy.incompleteSuffix}`}
                  </p>
                </>
              )}
            </div>
          </aside>
        </div>
        )}
      </main>
    </div>
  );
}

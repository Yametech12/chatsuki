import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Bell, Calendar, LogOut, MessageSquare } from 'lucide-react';
import type { SiteCopy, SiteLanguage } from '../i18n/copy';
import {
  canConfirmPilot,
  countConnectedAccounts,
  type DashboardConnections,
} from '../utils/demoBot';
import { isSupabaseConfigured, supabaseClient } from '../lib/supabaseClient';
import { getSession } from '../lib/auth';
import { RealDashboard } from './dashboard/RealDashboard';
import {
  ConfirmPilotPanel,
  RailNav,
  TabBar,
  WireBand,
  WireStrip,
  useDesktopWorkbench,
  type DashboardView,
  type WireConnection,
} from './dashboard/workbench';

interface DashboardPageProps {
  copy: SiteCopy['dashboard'];
  navCopy: SiteCopy['nav'];
  brand: string;
  language: SiteLanguage;
  onLanguageChange: (language: SiteLanguage) => void;
  userEmail: string;
  businessName: string;
  onBackToSite: () => void;
  onLogout: () => void;
}

const demoPrimaryBtnClass =
  'min-h-[46px] min-w-[44px] rounded-md bg-accent px-5 py-2.5 text-xs font-semibold text-accent-ink hover:bg-accent-hover active:translate-y-[1px] active:scale-[0.98] transition-[background-color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60 disabled:cursor-not-allowed';
const demoGhostBtnClass =
  'min-h-[46px] min-w-[44px] rounded-md border border-line-control bg-card px-5 py-2.5 text-xs font-semibold text-ink hover:border-accent/60 active:scale-[0.98] transition-[border-color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60 disabled:cursor-not-allowed';
const demoInputClass =
  'mt-1.5 min-h-[44px] w-full rounded-md border border-line-control bg-canvas px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none transition-colors duration-state ease-press';
const demoLabelClass = 'block text-xs font-medium text-muted';

export function DashboardPage({
  copy,
  navCopy,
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
  const [demoView, setDemoView] = useState<DashboardView>('bookings');

  // GT-234 Phase C: real mode only when Supabase is configured AND a real
  // session exists. Signed out, unconfigured, or the demo sign-in all keep
  // the demo behavior below exactly as it was.
  const [mode, setMode] = useState<'checking' | 'demo' | 'real'>(
    isSupabaseConfigured && supabaseClient ? 'checking' : 'demo',
  );
  const [realUserId, setRealUserId] = useState<string | null>(null);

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

  const handleRealBusinessName = useCallback((_name: string) => {}, []);
  const handleRealConnectedCount = useCallback((_count: number) => {}, []);

  const connectedCount = countConnectedAccounts(connections);
  const ready = canConfirmPilot(connections);

  const toggleConnection = (key: keyof DashboardConnections) => {
    setConnections((prev) => ({ ...prev, [key]: !prev[key] }));
    setPilotConfirmed(false);
  };

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col">
      <header className="border-b border-line bg-surface/92 backdrop-blur-md">
        <div className="mx-auto max-w-[1440px] px-3 min-[375px]:px-4 sm:px-6 py-3 flex flex-wrap min-[360px]:flex-nowrap items-center justify-between gap-2 sm:gap-3">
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
              aria-label={navCopy.languageAria}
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
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 rounded-full border border-line-control px-3 py-2 text-xs font-medium text-muted hover:border-accent/60 hover:text-ink active:scale-[0.98] transition-[border-color,color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface min-[1280px]:hidden"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">{copy.logout}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-6 py-8 sm:py-10">
        {mode === 'checking' && <p className="text-sm text-muted">{copy.real.loading}</p>}

        {mode === 'real' && realUserId && supabaseClient && (
          <RealDashboard
            copy={copy}
            language={language}
            client={supabaseClient}
            userId={realUserId}
            userEmail={userEmail}
            onBusinessName={handleRealBusinessName}
            onConnectedCount={handleRealConnectedCount}
            onLogout={onLogout}
          />
        )}

        {mode === 'demo' && (
          <DemoWorkbench
            copy={copy}
            view={demoView}
            onViewChange={setDemoView}
            connections={connections}
            onToggleConnection={toggleConnection}
            facebookPageName={facebookPageName}
            onFacebookPageNameChange={setFacebookPageName}
            telegramHandle={telegramHandle}
            onTelegramHandleChange={setTelegramHandle}
            priceListNote={priceListNote}
            onPriceListNoteChange={setPriceListNote}
            pilotConfirmed={pilotConfirmed}
            onPilotConfirm={() => setPilotConfirmed(true)}
            connectedCount={connectedCount}
            ready={ready}
            userEmail={userEmail}
            businessName={businessName}
            onLogout={onLogout}
          />
        )}
      </main>
    </div>
  );
}

function DemoWorkbench({
  copy,
  view,
  onViewChange,
  connections,
  onToggleConnection,
  facebookPageName,
  onFacebookPageNameChange,
  telegramHandle,
  onTelegramHandleChange,
  priceListNote,
  onPriceListNoteChange,
  pilotConfirmed,
  onPilotConfirm,
  connectedCount,
  ready,
  userEmail,
  businessName,
  onLogout,
}: {
  copy: SiteCopy['dashboard'];
  view: DashboardView;
  onViewChange: (view: DashboardView) => void;
  connections: DashboardConnections;
  onToggleConnection: (key: keyof DashboardConnections) => void;
  facebookPageName: string;
  onFacebookPageNameChange: (value: string) => void;
  telegramHandle: string;
  onTelegramHandleChange: (value: string) => void;
  priceListNote: string;
  onPriceListNoteChange: (value: string) => void;
  pilotConfirmed: boolean;
  onPilotConfirm: () => void;
  connectedCount: number;
  ready: boolean;
  userEmail: string;
  businessName: string;
  onLogout: () => void;
}) {
  const wireConnections: WireConnection[] = [
    { name: copy.real.connNameFacebook, connected: connections.facebook },
    { name: copy.real.connNameGoogle, connected: connections.google },
    { name: copy.real.connNameTelegram, connected: connections.telegram },
  ];
  const missingName = !connections.facebook
    ? copy.real.connNameFacebook
    : !connections.google
      ? copy.real.connNameGoogle
      : !connections.telegram
        ? copy.real.connNameTelegram
        : null;

  const sharePaper = (
    <section aria-label={copy.shareHeading} className="border border-line bg-card p-5 sm:p-6">
      <h2 className="text-lg font-semibold text-ink">{copy.shareHeading}</h2>
      <p className="mt-2 text-sm text-muted">{copy.shareBody}</p>
      <textarea
        rows={4}
        value={priceListNote}
        onChange={(e) => onPriceListNoteChange(e.target.value)}
        placeholder={copy.sharePlaceholder}
        aria-label={copy.shareAria}
        className="mt-3 w-full rounded-md border border-line-control bg-canvas px-4 py-3 text-sm text-ink placeholder:text-muted focus:border-accent focus:outline-none transition-colors duration-state ease-press"
      />
    </section>
  );

  const confirmPanel = (
    <ConfirmPilotPanel
      copy={copy}
      connectedCount={connectedCount}
      missingName={missingName}
      confirmed={pilotConfirmed}
      onConfirm={onPilotConfirm}
      userEmail={userEmail}
    />
  );

  const connectionBlock = (
    key: keyof DashboardConnections,
    title: string,
    body: string,
    icon: React.ReactNode,
    control: React.ReactNode,
    connectLabel: string,
    disconnectLabel: string,
  ) => {
    const connected = connections[key];
    return (
      <div className="relative pl-8">
        <span
          className={`absolute left-0 top-2 h-3 w-3 rounded-full border-2 ${
            connected ? 'border-brand-blue bg-brand-blue' : 'border-muted bg-card'
          }`}
        />
        <div className="flex items-start gap-3.5">
          <span
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border bg-surface ${
              connected ? 'border-accent/45 text-accent' : 'border-line text-muted'
            }`}
          >
            {icon}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-ink">{title}</h3>
              <span className={`text-xs font-semibold ${connected ? 'text-accent' : 'text-muted'}`}>
                · {connected ? copy.connectedBadge : copy.notConnectedBadge}
              </span>
            </div>
            <p className="mt-1 text-sm leading-relaxed text-muted">{body}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">{control}</div>
          <button
            type="button"
            onClick={() => onToggleConnection(key)}
            className={connected ? demoGhostBtnClass : demoPrimaryBtnClass}
          >
            {connected ? disconnectLabel : connectLabel}
          </button>
        </div>
      </div>
    );
  };

  const connectionsView = (
    <section aria-label={copy.heading}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-xl font-semibold text-ink">{copy.heading}</h2>
        <p className="font-mono text-xs font-semibold tabular-nums tracking-wide text-ink">
          {connectedCount} {copy.real.wireCounterSuffix}
        </p>
      </div>
      <p className="mt-1 text-xs text-muted">{copy.ownershipHint}</p>
      <div className="relative mt-6 space-y-9 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-[2px] before:bg-line">
        {connectionBlock(
          'facebook',
          copy.cards.facebook.title,
          copy.cards.facebook.body,
          <MessageSquare className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />,
          <div>
            <label htmlFor="fb-page-input" className={demoLabelClass}>
              {copy.cards.facebook.inputLabel}
            </label>
            <input
              id="fb-page-input"
              type="text"
              value={facebookPageName}
              onChange={(e) => onFacebookPageNameChange(e.target.value)}
              className={demoInputClass}
            />
          </div>,
          copy.cards.facebook.connectBtn,
          copy.cards.facebook.disconnectBtn,
        )}
        {connectionBlock(
          'google',
          copy.cards.google.title,
          copy.cards.google.body,
          <Calendar className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />,
          <p className="truncate border border-line bg-canvas px-3 py-3 text-xs text-ink">
            {userEmail}
          </p>,
          copy.cards.google.connectBtn,
          copy.cards.google.disconnectBtn,
        )}
        {connectionBlock(
          'telegram',
          copy.cards.telegram.title,
          copy.cards.telegram.body,
          <Bell className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />,
          <div>
            <label htmlFor="tg-handle-input" className={demoLabelClass}>
              {copy.cards.telegram.inputLabel}
            </label>
            <input
              id="tg-handle-input"
              type="text"
              value={telegramHandle}
              onChange={(e) => onTelegramHandleChange(e.target.value)}
              className={demoInputClass}
            />
          </div>,
          copy.cards.telegram.connectBtn,
          copy.cards.telegram.disconnectBtn,
        )}
      </div>
    </section>
  );

  const bookingsView = (
    <section aria-label={copy.real.bookings.heading}>
      <h2 className="text-xl font-semibold text-ink">{copy.real.bookings.heading}</h2>
      <div className="mt-4 border border-line bg-card">
        <div className="hidden grid-cols-[92px_minmax(0,1fr)_minmax(0,1fr)_auto] gap-3 border-b border-line px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-wide text-muted sm:grid">
          <span>{copy.real.bookings.colTime}</span>
          <span>{copy.real.bookings.colName}</span>
          <span>{copy.real.bookings.colService}</span>
          <span className="text-right">{copy.real.bookings.colStatus}</span>
        </div>
        <div
          className="flex min-h-[180px] items-center justify-center px-6 py-10"
          style={{
            backgroundImage:
              'repeating-linear-gradient(to bottom, transparent 0, transparent 35px, var(--color-line) 35px, var(--color-line) 36px)',
          }}
        >
          <p className="bg-card px-3 text-center font-mono text-sm text-muted">
            {copy.real.bookings.empty}
          </p>
        </div>
      </div>
    </section>
  );

  const desktop = useDesktopWorkbench();

  const center = desktop ? (
    view === 'connections' ? (
      connectionsView
    ) : view === 'sheet' ? (
      sharePaper
    ) : (
      bookingsView
    )
  ) : view === 'connections' ? (
    connectionsView
  ) : view === 'sheet' ? (
    <div className="space-y-6">
      {sharePaper}
      {confirmPanel}
    </div>
  ) : (
    <div className="space-y-4">
      <WireStrip
        copy={copy}
        connections={wireConnections}
        count={connectedCount}
        onSelectConnections={() => onViewChange('connections')}
      />
      {bookingsView}
    </div>
  );

  return (
    <div className="pb-20 min-[1280px]:pb-0">
      <div className="min-[1280px]:flex min-[1280px]:items-start min-[1280px]:gap-8">
        {desktop && (
          <RailNav
            copy={copy}
            view={view}
            onViewChange={onViewChange}
            businessName={businessName}
            userEmail={userEmail}
            onLogout={onLogout}
          />
        )}
        <div className="min-w-0 flex-1">
          {desktop && (
            <div className="mb-5">
              <WireBand
                copy={copy}
                connections={wireConnections}
                count={connectedCount}
                onSelectConnections={() => onViewChange('connections')}
              />
            </div>
          )}
          {center}
        </div>
        {desktop && (
          <aside className="w-[320px] shrink-0 space-y-6">
            {view !== 'sheet' && sharePaper}
            {confirmPanel}
          </aside>
        )}
      </div>
      <TabBar copy={copy} view={view} onViewChange={onViewChange} />
    </div>
  );
}

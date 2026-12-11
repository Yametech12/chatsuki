import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, Bell, Calendar, LogOut, MessageSquare } from 'lucide-react';
import type { LoginPlan, SiteCopy, SiteLanguage } from '../i18n/copy';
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
  /* GT-289 (L6): the plan restored from the login intent key (or the
     in-memory pick on the demo path), handed to the confirm panel. */
  plan?: LoginPlan | null;
  onBackToSite: () => void;
  onLogout: () => void;
}

const demoPrimaryBtnClass =
  'min-h-[46px] min-w-[44px] rounded-md bg-accent px-5 py-2.5 text-xs font-semibold text-accent-ink hover:bg-accent-hover active:translate-y-[1px] active:scale-[0.98] transition-[background-color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60 disabled:cursor-not-allowed';
const demoGhostBtnClass =
  'min-h-[46px] min-w-[44px] rounded-md border border-line bg-card px-5 py-2.5 text-xs font-semibold text-ink hover:border-accent/60 active:scale-[0.98] transition-[border-color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60 disabled:cursor-not-allowed';
const demoInputClass =
  'mt-1.5 min-h-[44px] w-full rounded-md border border-field bg-canvas px-3 py-2 text-base text-ink focus:border-accent focus:outline-2 focus:outline-offset-2 focus:outline-accent transition-colors duration-state ease-press';
const demoLabelClass = 'block text-xs font-medium text-muted';

export function DashboardPage({
  copy,
  brand,
  language,
  userEmail,
  businessName,
  plan,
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
  /* GT-293 Phase C: sign-out confirmation. Every Log out entry
     point in the dashboard shell (the header button and the rail
     buttons in both real and demo modes) calls requestSignOut,
     which only opens this confirmation; the original onLogout runs
     exactly once, and only from confirmSignOut. */
  const [confirmingSignOut, setConfirmingSignOut] = useState(false);
  const requestSignOut = useCallback(() => setConfirmingSignOut(true), []);
  const cancelSignOut = useCallback(() => setConfirmingSignOut(false), []);
  const confirmSignOut = useCallback(() => {
    setConfirmingSignOut(false);
    onLogout();
  }, [onLogout]);

  useEffect(() => {
    if (!confirmingSignOut) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmingSignOut(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmingSignOut]);

  // GT-234 Phase C: real mode only when Supabase is configured AND a real
  // session exists. Signed out, unconfigured, or the demo sign-in all keep
  // the demo behavior below exactly as it was.
  // GT-303: a rejected session check is its own 'error' mode with a
  // Retry, not the demo. A resolved null session is the intentional
  // signed-out path and still lands on demo, exactly as before.
  const [mode, setMode] = useState<'checking' | 'demo' | 'real' | 'error'>(
    isSupabaseConfigured && supabaseClient ? 'checking' : 'demo',
  );
  const [realUserId, setRealUserId] = useState<string | null>(null);

  const checkSession = useCallback(() => {
    if (!isSupabaseConfigured || !supabaseClient) {
      setMode('demo');
      return;
    }
    setMode('checking');
    getSession()
      .then((session) => {
        if (session?.user?.id) {
          setRealUserId(session.user.id);
          setMode('real');
        } else {
          setMode('demo');
        }
      })
      .catch(() => {
        setMode('error');
      });
  }, []);

  useEffect(() => {
    checkSession();
  }, [checkSession]);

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
              src="/brand/icon-192.png?v=614599a3"
              alt=""
              width={192}
              height={192}
              className="h-8 w-8 shrink-0 object-contain"
            />
            {brand}
          </button>

          <div className="flex items-center gap-1.5 sm:gap-3 text-sm">
            <span className="hidden md:inline text-muted truncate max-w-[200px]">
              {userEmail}
            </span>

            {/* GT-277: the language pill is removed by owner order;
                the language props stay wired in App for restore. */}
            <button
              type="button"
              onClick={onBackToSite}
              className="group min-h-[44px] min-w-[44px] inline-flex items-center gap-1.5 px-2 text-xs sm:text-sm font-medium text-muted hover:text-accent hover:bg-surface active:scale-[0.98] transition-[color,background-color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface rounded"
            >
              <ArrowLeft className="h-4 w-4 transition-transform duration-state ease-press group-hover:-translate-x-0.5" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden min-[375px]:inline">{copy.backToSite}</span>
            </button>

            <button
              type="button"
              onClick={requestSignOut}
              aria-label={copy.logout}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 rounded-full border border-line px-3 py-2 text-xs font-medium text-muted hover:border-accent/60 hover:text-ink active:scale-[0.98] transition-[border-color,color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface min-[1280px]:hidden"
            >
              <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">{copy.logout}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-[1440px] px-4 sm:px-6 py-8 sm:py-10">
        {mode === 'checking' && <p className="text-sm text-muted">{copy.real.loading}</p>}

        {mode === 'error' && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-ink" role="alert">
              {copy.real.sessionError}
            </p>
            <button type="button" onClick={checkSession} className={demoGhostBtnClass}>
              {copy.real.retryBtn}
            </button>
          </div>
        )}

        {mode === 'real' && realUserId && supabaseClient && (
          <RealDashboard
            copy={copy}
            language={language}
            client={supabaseClient}
            userId={realUserId}
            userEmail={userEmail}
            plan={plan}
            onBusinessName={handleRealBusinessName}
            onConnectedCount={handleRealConnectedCount}
            onLogout={requestSignOut}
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
            plan={plan}
            onLogout={requestSignOut}
          />
        )}
      </main>

      {/* GT-293: the confirm-enter token (560ms with a 120ms delay,
          built for the booking confirmation arrival) is not reused
          here; a modal the owner summoned should appear at once.
          The overlay is fixed, so it never shifts page layout. */}
      {confirmingSignOut && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/55 px-4"
          role="dialog"
          aria-modal="true"
          aria-label={copy.signOutHeading}
          aria-labelledby="sign-out-confirm-title"
          onClick={cancelSignOut}
        >
          <div
            className="w-full max-w-md rounded-3xl border border-line bg-card p-6 sm:p-8 shadow-[0_28px_72px_rgba(28,27,24,0.28)]"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="sign-out-confirm-title" className="font-serif text-2xl font-semibold text-ink">
              {copy.signOutHeading}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">{copy.signOutBody}</p>
            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                autoFocus
                onClick={cancelSignOut}
                className="min-h-[48px] min-w-[44px] rounded-full border border-line bg-card px-6 py-3 text-sm font-semibold text-ink hover:bg-surface active:scale-[0.98] transition-[background-color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              >
                {copy.signOutStayBtn}
              </button>
              <button
                type="button"
                onClick={confirmSignOut}
                className="min-h-[48px] min-w-[44px] rounded-full bg-accent px-6 py-3 text-sm font-semibold text-accent-ink hover:bg-accent-hover active:translate-y-[1px] active:scale-[0.98] transition-[background-color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card"
              >
                {copy.signOutConfirmBtn}
              </button>
            </div>
          </div>
        </div>
      )}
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
  plan,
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
  plan?: LoginPlan | null;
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
        className="mt-3 w-full rounded-md border border-field bg-canvas px-4 py-3 text-base text-ink placeholder:text-muted focus:border-accent focus:outline-2 focus:outline-offset-2 focus:outline-accent transition-colors duration-state ease-press"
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
      plan={plan}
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
        {/* GT-284: the ruled-paper background lines behind the demo
            empty state are removed, matching the GT-275 removal in
            the real register (owner's decorative-line ban). The demo
            copy of the register had kept the pattern. */}
        <div className="flex min-h-[180px] items-center justify-center px-6 py-10">
          <p className="px-3 text-center font-mono text-sm text-muted">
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
    <div className="pb-28 min-[1280px]:pb-0">
      <p className="mb-4 text-xs text-muted">Demo dashboard. Nothing here is saved.</p>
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

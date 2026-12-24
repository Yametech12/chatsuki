import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Bell, Calendar, MessageSquare } from 'lucide-react';
import type { LoginPlan, SiteCopy, SiteLanguage } from '../../i18n/copy';
import {
  createBusiness,
  createPriceItem,
  disconnectConnection,
  getOwnBusiness,
  getSubscription,
  resolveOperatorAccess,
  listAllPriceItems,
  listBookings,
  listConnections,
  listLeads,
  listOrders,
  listOwnOrders,
  markOrderDepositPaid,
  saveOrderPaymentReference,
  setPriceItemActive,
  updateBookingStatus,
  updateBusinessPilotConfirmed,
  updateBusinessSlug,
  updateLeadStatus,
  updateOrderStatus,
  updatePriceItem,
  updatePriceItemSortOrder,
  upsertConnection,
  type BookingRow,
  type BookingStatus,
  type BusinessRow,
  type ConnectionType,
  type LeadRow,
  type OrderRow,
  type PipelineStatus,
  type PriceSheetItemRow,
} from '../../lib/data';
import {
  SAMPLE_MENU_ITEMS,
  bookingReceiptStates,
  buildBotQuoteLine,
  buildReminderText,
  buildRegisterDays,
  connectionPillState,
  connectionsToCardStates,
  countConnectedCards,
  createGenerationGuard,
  formatDayHeading,
  formatRegisterTime,
  formatScheduledFor,
  needsAttentionBookings,
  ownerBookingNumbers,
  parsePriceInput,
  sandboxStarterQuestions,
  swapSortOrders,
  walkthroughStep,
  withTimeout,
  type ConnectionCardState,
  type ConnectionPillState,
  type GenerationGuard,
} from '../../lib/dashboardModel';
import { formatPhpPrice } from '../../utils/demoBot';
import { confirmPilotViaApi } from '../../lib/pilotConfirm';
import {
  createAgentKey,
  listAgentKeys,
  revokeAgentKey,
  type AgentApiKeyRow,
} from '../../lib/agentKeys';
import { deskUrlFor, isValidDeskSlug, suggestDeskSlug } from '../../lib/deskSlug';
import { deskQrFor, deskQrSvgPath } from '../../lib/deskQr';
import {
  ConfirmPilotPanel,
  ConnectionsSkeleton,
  InlineErrorBanner,
  PipelineSkeleton,
  PriceSheetSkeleton,
  ProfileSkeleton,
  RailNav,
  RegisterSkeleton,
  StatusStamp,
  TabBar,
  WireBand,
  WireCounter,
  WireStrip,
  recordBtnClass,
  useDesktopWorkbench,
  type DashboardView,
  type WireConnection,
} from './workbench';

type DashCopy = SiteCopy['dashboard'];
type LoadState = 'loading' | 'ready' | 'error';

/*
  GT-254: the data-backed dashboard in the workbench composition. One
  desk (rail, register, sheet paper, connection wire) replaces the
  card stack. Every data call below is the one the previous layout
  made; only the composition, states, and presentation changed.
*/

const inputClass =
  'mt-1.5 min-h-[44px] w-full rounded-md border border-field bg-canvas px-3 py-2 text-base text-ink focus:border-accent focus:outline-2 focus:outline-offset-2 focus:outline-accent transition-colors duration-state ease-press';
const labelClass = 'block text-xs font-medium text-muted';
const primaryBtnClass =
  'min-h-[46px] min-w-[44px] rounded-md bg-accent px-5 py-2.5 text-xs font-semibold text-accent-ink hover:bg-accent-hover active:translate-y-[1px] active:scale-[0.98] transition-[background-color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60 disabled:cursor-not-allowed';
const ghostBtnClass =
  'min-h-[46px] min-w-[44px] rounded-md border border-line bg-card px-5 py-2.5 text-xs font-semibold text-ink hover:border-accent/60 active:scale-[0.98] transition-[border-color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60 disabled:cursor-not-allowed';
const smallBtnClass =
  'min-h-[44px] rounded-md border border-line bg-card px-3 py-2 text-xs font-semibold text-ink hover:border-accent/60 active:scale-[0.98] transition-[border-color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed';
const panelClass = 'border border-line bg-card p-5 sm:p-6';

type SectionKind =
  | 'profile'
  | 'connections'
  | 'priceSheet'
  | 'bookings'
  | 'pipeline'
  | 'agentAccess';

/*
  GT-292 Phase A: loading now renders the section skeleton that
  matches the real layout instead of a plain text line; the error
  branch keeps its role="alert" plus Retry behavior, presented as the
  one calm inline banner shared by every section.
*/
function SectionStatus({
  state,
  copy,
  onRetry,
  section,
}: {
  state: LoadState;
  copy: DashCopy;
  onRetry: () => void;
  section: SectionKind;
}) {
  if (state === 'loading') {
    switch (section) {
      case 'profile':
        return <ProfileSkeleton />;
      case 'connections':
        return <ConnectionsSkeleton />;
      case 'priceSheet':
        return <PriceSheetSkeleton />;
      case 'bookings':
        return <RegisterSkeleton />;
      case 'pipeline':
        return <PipelineSkeleton />;
      case 'agentAccess':
        return <PriceSheetSkeleton />;
    }
  }
  if (state === 'error') {
    return (
      <InlineErrorBanner
        message={copy.real.loadError}
        retryLabel={copy.real.retryBtn}
        onRetry={onRetry}
      />
    );
  }
  return null;
}

/* GT-292 Phase A: mutation failures use the same inline banner. */
function ActionErrorBanner({ show, copy }: { show: boolean; copy: DashCopy }) {
  if (!show) return null;
  return <InlineErrorBanner message={copy.real.loadError} />;
}

const CONNECTION_ORDER: ConnectionType[] = ['facebook_page', 'google_calendar', 'telegram'];

interface RealDashboardProps {
  copy: DashCopy;
  language: SiteLanguage;
  client: SupabaseClient;
  userId: string;
  userEmail: string;
  plan?: LoginPlan | null;
  onBusinessName: (name: string) => void;
  onConnectedCount: (count: number) => void;
  onLogout: () => void;
}

export function RealDashboard({
  copy,
  language,
  client,
  userId,
  userEmail,
  plan,
  onBusinessName,
  onConnectedCount,
  onLogout,
}: RealDashboardProps) {
  const [business, setBusiness] = useState<BusinessRow | null>(null);
  const [state, setState] = useState<LoadState>('loading');
  const [reloadKey, setReloadKey] = useState(0);
  const [nameInput, setNameInput] = useState('');
  const [categoryInput, setCategoryInput] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(false);
  const [view, setView] = useState<DashboardView>('bookings');
  const [pilotConfirmed, setPilotConfirmed] = useState(false);
  /* GT-303: operator gate for the sales pipeline section. Best
     effort alongside the business load; defaults to false. */
  const [isOperator, setIsOperator] = useState(false);

  useEffect(() => {
    let cancelled = false;
    resolveOperatorAccess(client, userId)
      .then((value) => {
        if (!cancelled) setIsOperator(value);
      })
      .catch(() => {
        if (!cancelled) setIsOperator(false);
      });
    return () => {
      cancelled = true;
    };
  }, [client, userId]);
  const desktop = useDesktopWorkbench();
  const profileGuardRef = useRef<GenerationGuard | null>(null);
  if (!profileGuardRef.current) profileGuardRef.current = createGenerationGuard();

  useEffect(() => {
    const guard = profileGuardRef.current as GenerationGuard;
    const token = guard.begin();
    const forUser = userId;
    setState('loading');
    withTimeout(getOwnBusiness(client, userId))
      .then((row) => {
        if (!guard.isLatest(token) || forUser !== userId) return;
        setBusiness(row);
        if (row) onBusinessName(row.name);
        setState('ready');
      })
      .catch(() => {
        if (guard.isLatest(token)) setState('error');
      });
    return () => {
      guard.invalidate();
    };
  }, [client, userId, reloadKey, onBusinessName]);

  const handleCreate = async () => {
    const name = nameInput.trim();
    const category = categoryInput.trim();
    if (!name || !category || creating) return;
    setCreating(true);
    setCreateError(false);
    try {
      const row = await withTimeout(
        createBusiness(client, { owner_id: userId, name, category }),
      );
      setBusiness(row);
      onBusinessName(row.name);
    } catch {
      setCreateError(true);
    } finally {
      setCreating(false);
    }
  };

  if (state !== 'ready' || !business) {
    return (
      <div className={panelClass}>
        <h2 className="text-lg font-semibold text-ink">{copy.real.businessHeading}</h2>
        <SectionStatus
          state={state}
          copy={copy}
          onRetry={() => setReloadKey((k) => k + 1)}
          section="profile"
        />
        {state === 'ready' && !business && (
          <div className="mt-3 space-y-4">
            <p className="text-sm text-muted">{copy.real.businessNone}</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="real-biz-name" className={labelClass}>
                  {copy.real.businessNameLabel}
                </label>
                <input
                  id="real-biz-name"
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="real-biz-category" className={labelClass}>
                  {copy.real.businessCategoryLabel}
                </label>
                <input
                  id="real-biz-category"
                  type="text"
                  value={categoryInput}
                  onChange={(e) => setCategoryInput(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
            <ActionErrorBanner show={createError} copy={copy} />
            <button
              type="button"
              onClick={() => void handleCreate()}
              disabled={creating || !nameInput.trim() || !categoryInput.trim()}
              className={primaryBtnClass}
            >
              {copy.real.businessCreateBtn}
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <RealWorkbench
      copy={copy}
      language={language}
      client={client}
      business={business}
      userId={userId}
      userEmail={userEmail}
      plan={plan}
      view={view}
      onViewChange={setView}
      desktop={desktop}
      pilotConfirmed={pilotConfirmed}
      isOperator={isOperator}
      onPilotConfirmed={() => setPilotConfirmed(true)}
      onPilotReset={() => setPilotConfirmed(false)}
      onConnectedCount={onConnectedCount}
      onLogout={onLogout}
    />
  );
}

function RealWorkbench({
  copy,
  language,
  client,
  business,
  userId,
  userEmail,
  plan,
  view,
  onViewChange,
  desktop,
  pilotConfirmed,
  isOperator,
  onPilotConfirmed,
  onPilotReset,
  onConnectedCount,
  onLogout,
}: {
  copy: DashCopy;
  language: SiteLanguage;
  client: SupabaseClient;
  business: BusinessRow;
  userId: string;
  userEmail: string;
  plan?: LoginPlan | null;
  view: DashboardView;
  onViewChange: (view: DashboardView) => void;
  desktop: boolean;
  pilotConfirmed: boolean;
  isOperator: boolean;
  onPilotConfirmed: () => void;
  onPilotReset: () => void;
  onConnectedCount: (count: number) => void;
  onLogout: () => void;
}) {
  const [connState, setConnState] = useState<LoadState>('loading');
  const [cards, setCards] = useState<Record<ConnectionType, ConnectionCardState> | null>(null);
  const [telegramHandle, setTelegramHandle] = useState('');
  const [connBusy, setConnBusy] = useState<ConnectionType | null>(null);
  const [connActionError, setConnActionError] = useState(false);
  const connGuardRef = useRef<GenerationGuard | null>(null);
  if (!connGuardRef.current) connGuardRef.current = createGenerationGuard();

  const loadConnections = useCallback(async () => {
    const guard = connGuardRef.current as GenerationGuard;
    const token = guard.begin();
    const forBusiness = business.id;
    setConnState('loading');
    try {
      const rows = await withTimeout(listConnections(client, business.id));
      if (!guard.isLatest(token) || forBusiness !== business.id) return;
      const next = connectionsToCardStates(rows);
      setCards(next);
      onConnectedCount(countConnectedCards(next));
      const telegramLabel = next.telegram.externalLabel;
      if (telegramLabel) setTelegramHandle(telegramLabel);
      setConnState('ready');
    } catch {
      if (guard.isLatest(token)) setConnState('error');
    }
  }, [client, business.id, onConnectedCount]);

  useEffect(() => {
    void loadConnections();
  }, [loadConnections]);

  useEffect(() => {
    const guard = connGuardRef.current as GenerationGuard;
    return () => guard.invalidate();
  }, []);

  const [hasPriceItems, setHasPriceItems] = useState(false);
  const sheetCountGuardRef = useRef<GenerationGuard | null>(null);
  if (!sheetCountGuardRef.current) sheetCountGuardRef.current = createGenerationGuard();

  useEffect(() => {
    const guard = sheetCountGuardRef.current as GenerationGuard;
    const token = guard.begin();
    const forBusiness = business.id;
    withTimeout(listAllPriceItems(client, business.id))
      .then((rows) => {
        if (!guard.isLatest(token) || forBusiness !== business.id) return;
        setHasPriceItems(rows.length > 0);
      })
      .catch(() => {
        if (guard.isLatest(token)) setHasPriceItems(false);
      });
    return () => {
      guard.invalidate();
    };
  }, [client, business.id]);

  const connectedCount = cards ? countConnectedCards(cards) : 0;

  /*
    GT-303: confirmation no longer depends on the connection count.
    GT-302 required all 3 accounts connected before the panel was
    ready and reset the local state below that bar; GT-303 confirms
    against the business profile alone, because the connections are
    finished together with the Chatsuki team during the walkthrough.
  */
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  /*
    GT-308: the confirmation-pending state. It is set when the
    business row carries a pilot_confirmed_at (014) but no
    subscription row backs it, which is what happens when
    /api/pilot could not record the confirmation (for example its
    503 before migration 000 is applied). The panel then shows the
    setup-in-progress status with confirmation-pending wording,
    never the confirmed state: confirmed requires the API success
    or a hydrated subscription row.
  */
  const [confirmPending, setConfirmPending] = useState(false);

  const handleConfirmPilot = async () => {
    if (confirmBusy) return;
    setConfirmBusy(true);
    setConfirmError(null);
    const planValue: 'pilot' | 'regular' = plan === 'regular' ? 'regular' : 'pilot';
    try {
      let apiOk = false;
      try {
        const { data } = await client.auth.getSession();
        const token = data.session?.access_token ?? null;
        if (token) {
          const result = await confirmPilotViaApi(
            { fetchFn: (input, init) => fetch(input, init) },
            token,
            business.id,
            planValue,
          );
          apiOk = result.ok;
        }
      } catch {
        apiOk = false;
      }
      if (apiOk) {
        setConfirmPending(false);
        onPilotConfirmed();
        // GT-303: keep the 014 business-row write as the fallback
        // record even when the API path recorded the subscription.
        void withTimeout(
          updateBusinessPilotConfirmed(client, business.id, new Date().toISOString()),
        ).catch(() => {
          // Best effort only; the API already recorded the confirm.
        });
        return;
      }
      /*
        GT-308: the API did not record the confirmation, so the
        014 business-row write is kept only as the pending record.
        It no longer drives the confirmed UI on its own.
      */
      try {
        await withTimeout(
          updateBusinessPilotConfirmed(client, business.id, new Date().toISOString()),
        );
        setConfirmPending(true);
      } catch {
        setConfirmError(copy.confirmErrorNote);
      }
    } finally {
      setConfirmBusy(false);
    }
  };

  /*
    GT-303: hydrate the confirmed state when the business loads,
    once per business. The subscriptions row (via getSubscription)
    is the primary source; the business row's own
    pilot_confirmed_at from GT-302 is the fallback. There is no
    connection-count condition anymore.
    GT-308: the fallback no longer confirms on its own; a 014
    timestamp without a subscription row hydrates the pending
    state instead (see the confirmPending note above).
  */
  const restoredPilotRef = useRef<string | null>(null);
  useEffect(() => {
    if (restoredPilotRef.current === business.id) return;
    restoredPilotRef.current = business.id;
    let cancelled = false;
    void (async () => {
      const subscription = await getSubscription(client, business.id);
      if (cancelled) return;
      if (subscription?.pilot_confirmed_at) {
        setConfirmPending(false);
        onPilotConfirmed();
      } else if (business.pilot_confirmed_at) {
        /* GT-308: a 014 timestamp alone is a pending record, not
           a confirmation; see the confirmPending note above. */
        setConfirmPending(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client, business, onPilotConfirmed]);

  const handleDisconnect = async (type: ConnectionType) => {
    if (connBusy) return;
    setConnBusy(type);
    setConnActionError(false);
    try {
      await withTimeout(disconnectConnection(client, business.id, type));
      await loadConnections();
    } catch {
      setConnActionError(true);
    } finally {
      setConnBusy(null);
    }
  };

  /*
    GT-308: saving a Telegram handle no longer claims a verified
    connection. Nothing checks the handle today (the verification
    code flow is GT-305), so the row is stored as 'pending': the
    card shows Pending verification, the saved note explains the
    team verifies it during setup, and the status never counts as
    connected anywhere (isConnected is true only for 'connected').
  */
  const handleTelegramConnect = async () => {
    const handle = telegramHandle.trim();
    if (!handle || connBusy) return;
    setConnBusy('telegram');
    setConnActionError(false);
    try {
      await withTimeout(
        upsertConnection(client, {
          business_id: business.id,
          type: 'telegram',
          status: 'pending',
          external_id: handle,
          external_label: handle,
        }),
      );
      await loadConnections();
    } catch {
      setConnActionError(true);
    } finally {
      setConnBusy(null);
    }
  };

  const wireNames: Record<ConnectionType, string> = {
    facebook_page: copy.real.connNameFacebook,
    google_calendar: copy.real.connNameGoogle,
    telegram: copy.real.connNameTelegram,
  };
  const wireConnections: WireConnection[] = CONNECTION_ORDER.map((type) => ({
    name: wireNames[type],
    connected: Boolean(cards?.[type].isConnected),
  }));
  const firstMissing = CONNECTION_ORDER.find((type) => !cards?.[type].isConnected);
  const missingName = firstMissing ? wireNames[firstMissing] : null;

  const sheetEditor = (
    <PriceSheetEditor copy={copy} client={client} businessId={business.id} />
  );
  const confirmPanel = (
    <ConfirmPilotPanel
      copy={copy}
      connectedCount={connectedCount}
      missingName={missingName}
      confirmed={pilotConfirmed}
      onConfirm={() => void handleConfirmPilot()}
      userEmail={userEmail}
      plan={plan}
      forceReady
      busy={confirmBusy}
      readyNoteText={copy.profileReadyNote}
      errorNote={confirmError}
      pendingConfirmation={confirmPending}
      setupDeskUrl={pilotConfirmed || confirmPending ? deskUrlFor(business) : null}
    />
  );
  /* GT-306: the deposit instructions and payment reference entry,
     shown once the owner has an order of their own (from /api/pilot). */
  const depositPanel = <DepositPanel copy={copy} client={client} userId={userId} />;
  /* GT-328: the Agent API signpost rides with the other setup
     panels (aside on desktop, the setup stacks on mobile). */
  const agentApiPanel = <AgentApiPanel copy={copy} />;
  const connectionsView = (
    <ConnectionsWire
      copy={copy}
      state={connState}
      cards={cards}
      telegramHandle={telegramHandle}
      onTelegramHandleChange={setTelegramHandle}
      busy={connBusy}
      actionError={connActionError}
      userEmail={userEmail}
      connectedCount={connectedCount}
      onRetry={() => void loadConnections()}
      onDisconnect={(type) => void handleDisconnect(type)}
      onTelegramConnect={() => void handleTelegramConnect()}
      hasPriceItems={hasPriceItems}
    />
  );

  /* GT-296: the sandbox lives on its own tab now, always open; it no
     longer rides at the foot of the bookings and sheet views. */
  const testbotView = (
    <SandboxWithItems
      copy={copy}
      client={client}
      businessId={business.id}
      language={language}
      alwaysOpen
    />
  );

  /* GT-331: the AI Agent Access view: the owner's own Agent API
     keys and the MCP connect details. */
  const agentAccessView = (
    <AgentAccessSection copy={copy} client={client} businessId={business.id} />
  );

  const bookingsView = (
    <div className="space-y-10">
      <DeskLinkPanel copy={copy} client={client} business={business} />
      <BookingsRegister copy={copy} language={language} client={client} businessId={business.id} businessName={business.name} />
      {/* GT-303: the sales pipeline is operator-only. */}
      {isOperator && <PipelineSection copy={copy} client={client} />}
    </div>
  );

  const sheetView = (
    <div className="space-y-6">
      {sheetEditor}
    </div>
  );

  const center = desktop ? (
    view === 'connections' ? (
      connectionsView
    ) : view === 'sheet' ? (
      sheetView
    ) : view === 'testbot' ? (
      testbotView
    ) : view === 'agentAccess' ? (
      agentAccessView
    ) : (
      bookingsView
    )
  ) : view === 'connections' ? (
    connectionsView
  ) : view === 'agentAccess' ? (
    agentAccessView
  ) : view === 'testbot' ? (
    testbotView
  ) : view === 'sheet' ? (
    <div className="space-y-6">
      {sheetView}
      {confirmPanel}
      {depositPanel}
      {agentApiPanel}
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
      {agentApiPanel}
    </div>
  );

  return (
    <div className="pb-28 min-[1280px]:pb-0">
      <div className="min-[1280px]:flex min-[1280px]:items-start min-[1280px]:gap-8 overflow-x-clip">
        {desktop && (
          <RailNav
            copy={copy}
            view={view}
            onViewChange={onViewChange}
            businessName={business.name}
            businessCategory={business.category}
            userEmail={userEmail}
            onLogout={onLogout}
            showTestBot
            showAgentAccess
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
            {view !== 'sheet' && sheetEditor}
            {confirmPanel}
            {depositPanel}
            {agentApiPanel}
          </aside>
        )}
      </div>
      <TabBar copy={copy} view={view} onViewChange={onViewChange} showTestBot showAgentAccess />
    </div>
  );
}

function ConnectionsWire({
  copy,
  state,
  cards,
  telegramHandle,
  onTelegramHandleChange,
  busy,
  actionError,
  userEmail,
  connectedCount,
  onRetry,
  onDisconnect,
  onTelegramConnect,
  hasPriceItems,
}: {
  copy: DashCopy;
  state: LoadState;
  cards: Record<ConnectionType, ConnectionCardState> | null;
  telegramHandle: string;
  onTelegramHandleChange: (value: string) => void;
  busy: ConnectionType | null;
  actionError: boolean;
  userEmail: string;
  connectedCount: number;
  onRetry: () => void;
  onDisconnect: (type: ConnectionType) => void;
  onTelegramConnect: () => void;
  hasPriceItems: boolean;
}) {
  const connCopy = copy.real.connections;
  const pillLabel = (pill: ConnectionPillState): string =>
    pill === 'live'
      ? connCopy.pillLive
      : pill === 'pending-walkthrough'
        ? connCopy.pillPendingWalkthrough
        : pill === 'pending-verification'
          ? connCopy.pillPendingVerification
          : connCopy.pillNotConnected;
  const pill = (card: ConnectionCardState | undefined) => {
    if (!card) return null;
    const stateForCard = connectionPillState(card);
    const classes =
      stateForCard === 'live'
        ? 'border-accent text-accent'
        : stateForCard === 'pending-walkthrough' || stateForCard === 'pending-verification'
          ? 'border-line text-ink'
          : 'border-line text-muted';
    return (
      <span
        className={`inline-flex items-center rounded-md border px-2 py-1 text-xs font-semibold ${classes}`}
      >
        {pillLabel(stateForCard)}
      </span>
    );
  };
  const currentStep = walkthroughStep({ hasPriceItems, cards });
  const stepLabels = [connCopy.stepSheetReady, connCopy.stepWalkthrough, connCopy.stepBotLive];
  const badge = (card: ConnectionCardState | undefined) => {
    if (!card) return null;
    if (card.status === 'error') {
      return <span className="text-xs font-semibold text-ink">· {copy.real.errorBadge}</span>;
    }
    if (card.status === 'pending') {
      /* GT-308: a saved but unverified connection reads as pending
         verification, never as connected or as plain not connected. */
      return (
        <span className="text-xs font-semibold text-muted">
          · {connCopy.pillPendingVerification}
        </span>
      );
    }
    return (
      <span className={`text-xs font-semibold ${card.isConnected ? 'text-accent' : 'text-muted'}`}>
        · {card.isConnected ? copy.connectedBadge : copy.notConnectedBadge}
      </span>
    );
  };

  const nodeDot = (card: ConnectionCardState | undefined) => (
    <span
      className={`absolute left-0 top-2 h-3 w-3 rounded-full border-2 ${
        card?.isConnected ? 'border-brand-blue bg-brand-blue' : 'border-muted bg-card'
      }`}
    />
  );

  const oauthBlock = (
    type: 'facebook_page' | 'google_calendar',
    title: string,
    body: string,
    icon: React.ReactNode,
    fallbackLabel: string,
    disconnectLabel: string,
    connectLabel: string,
  ) => {
    const card = cards?.[type];
    return (
      <div className="relative pl-8">
        {nodeDot(card)}
        <div className="flex items-start gap-3.5">
          <span
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border bg-surface ${
              card?.isConnected ? 'border-accent/45 text-accent' : 'border-line text-muted'
            }`}
          >
            {icon}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-ink">{title}</h3>
              {badge(card)}
              {pill(card)}
            </div>
            <p className="mt-1 text-sm leading-relaxed text-muted">{body}</p>
          </div>
        </div>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="min-w-0 flex-1 truncate border border-line bg-canvas px-3 py-3 text-xs text-ink">
            {card?.externalLabel ?? fallbackLabel}
          </p>
          {card?.isConnected || card?.status === 'error' ? (
            <button
              type="button"
              onClick={() => onDisconnect(type)}
              disabled={busy === type}
              className={ghostBtnClass}
            >
              {disconnectLabel}
            </button>
          ) : (
            /* GT-303: OAuth connections are set up with the Chatsuki
               team, so the not-connected state shows a status badge
               instead of a permanently disabled connect button. The
               connectLabel prop stays for signature compatibility. */
            <span className="inline-flex min-h-[44px] items-center rounded-md border border-line bg-card px-3 py-2 text-xs font-semibold text-muted">
              {copy.real.assistedSetupBadge}
            </span>
          )}
        </div>
        {!card?.isConnected && card?.status !== 'error' && (
          <p className="mt-2 text-xs text-muted">{copy.real.oauthNote}</p>
        )}
      </div>
    );
  };

  const telegramCard = cards?.telegram;

  return (
    <section aria-label={copy.heading}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-xl font-semibold text-ink">{copy.heading}</h2>
        <WireCounter copy={copy} count={connectedCount} />
      </div>
      <div className="mt-3">
        <SectionStatus state={state} copy={copy} onRetry={onRetry} section="connections" />
      </div>
      <ActionErrorBanner show={actionError} copy={copy} />
      {state === 'ready' && (
        <div className="mt-5 border border-line bg-card p-5">
          <h3 className="text-sm font-semibold text-ink">{connCopy.stepsHeading}</h3>
          <ol className="mt-3 space-y-2">
            {stepLabels.map((label, index) => {
              const stepNumber = (index + 1) as 1 | 2 | 3;
              const isCurrent = stepNumber === currentStep;
              const isDone = stepNumber < currentStep;
              return (
                <li
                  key={label}
                  aria-current={isCurrent ? 'step' : undefined}
                  className={`flex items-center gap-2.5 text-sm ${isCurrent ? 'font-semibold text-accent' : isDone ? 'text-ink' : 'text-muted'}`}
                >
                  <span
                    className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold ${isCurrent ? 'border-accent text-accent' : 'border-line text-muted'}`}
                  >
                    {stepNumber}
                  </span>
                  {label}
                </li>
              );
            })}
          </ol>
          <p className="mt-3 text-sm leading-relaxed text-muted">{connCopy.walkthroughHelper}</p>
        </div>
      )}
      {state === 'ready' && (
        <div className="relative mt-6 space-y-9 before:absolute before:bottom-2 before:left-[5px] before:top-2 before:w-[2px] before:bg-line">
          {oauthBlock(
            'facebook_page',
            copy.cards.facebook.title,
            copy.cards.facebook.body,
            <MessageSquare className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />,
            copy.cards.facebook.inputLabel,
            copy.cards.facebook.disconnectBtn,
            copy.cards.facebook.connectBtn,
          )}
          {oauthBlock(
            'google_calendar',
            copy.cards.google.title,
            copy.cards.google.body,
            <Calendar className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />,
            userEmail,
            copy.cards.google.disconnectBtn,
            copy.cards.google.connectBtn,
          )}
          <div className="relative pl-8">
            {nodeDot(telegramCard)}
            <div className="flex items-start gap-3.5">
              <span
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border bg-surface ${
                  telegramCard?.isConnected ? 'border-accent/45 text-accent' : 'border-line text-muted'
                }`}
              >
                <Bell className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-ink">{copy.cards.telegram.title}</h3>
                  {badge(telegramCard)}
                  {pill(telegramCard)}
                </div>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  {copy.cards.telegram.body}
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="min-w-0 flex-1">
                <label htmlFor="real-tg-handle" className={labelClass}>
                  {copy.cards.telegram.inputLabel}
                </label>
                <input
                  id="real-tg-handle"
                  type="text"
                  value={telegramHandle}
                  onChange={(e) => onTelegramHandleChange(e.target.value)}
                  className={inputClass}
                />
              </div>
              {telegramCard?.isConnected ||
              telegramCard?.status === 'error' ||
              telegramCard?.status === 'pending' ? (
                <button
                  type="button"
                  onClick={() => onDisconnect('telegram')}
                  disabled={busy === 'telegram'}
                  className={ghostBtnClass}
                >
                  {copy.cards.telegram.disconnectBtn}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onTelegramConnect}
                  disabled={busy === 'telegram' || !telegramHandle.trim()}
                  className={primaryBtnClass}
                >
                  {copy.cards.telegram.connectBtn}
                </button>
              )}
            </div>
            {telegramCard?.status === 'pending' && (
              <p className="mt-2 text-xs text-muted">{copy.cards.telegram.savedNote}</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

type SandboxMessage = { role: 'user' | 'model'; text: string };

/*
  GT-292 Phase B: Test Your Bot sandbox. Every answer comes from the
  real desk engine (POST /api/desk, the public desk contract); this
  component never builds an answer locally. The payload keeps at most
  the last 12 messages, the request times out after 10 seconds via
  AbortController, and a failed send keeps the last question so Retry
  resends exactly that history.
*/
function TestBotSandbox({
  copy,
  businessId,
  items,
  language,
  alwaysOpen = false,
}: {
  copy: DashCopy;
  businessId: string;
  items: PriceSheetItemRow[];
  /* GT-303: the dashboard language, sent as the desk request lang. */
  language: SiteLanguage;
  /* GT-296: on its own tab the panel starts open and the toggle is
     gone; the tab itself is the open and close control. */
  alwaysOpen?: boolean;
}) {
  const sandboxCopy = copy.real.sandbox;
  const [open, setOpen] = useState(alwaysOpen);
  const [messages, setMessages] = useState<SandboxMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(false);
  const sendingRef = useRef(false);

  const performRequest = async (history: SandboxMessage[]) => {
    if (sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setError(false);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch('/api/desk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          business: businessId,
          messages: history.slice(-12),
          lang: language,
        }),
        signal: controller.signal,
      });
      const data = (await response.json().catch(() => null)) as { reply?: unknown } | null;
      if (!data || typeof data.reply !== 'string' || !data.reply) {
        throw new Error('desk reply missing');
      }
      setMessages((current) => [...current, { role: 'model', text: data.reply as string }]);
    } catch {
      setError(true);
    } finally {
      clearTimeout(timer);
      sendingRef.current = false;
      setSending(false);
    }
  };

  const sendNew = (raw: string) => {
    const text = raw.trim();
    if (!text || sendingRef.current) return;
    const history: SandboxMessage[] = [...messages, { role: 'user', text }];
    setMessages(history);
    setInput('');
    void performRequest(history);
  };

  const chips = sandboxStarterQuestions(items);

  return (
    <section aria-label={sandboxCopy.title} className={panelClass}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-ink">{sandboxCopy.title}</h2>
        {!alwaysOpen && (
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            className={ghostBtnClass}
          >
            {open ? sandboxCopy.hideBtn : sandboxCopy.toggleBtn}
          </button>
        )}
      </div>
      {open && (
        <div className="mt-3">
          <p className="text-sm leading-relaxed text-muted">{sandboxCopy.intro}</p>
          {items.length === 0 ? (
            <p className="mt-3 text-sm text-muted">{sandboxCopy.emptySheetNote}</p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {chips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  disabled={sending}
                  onClick={() => sendNew(chip)}
                  className={smallBtnClass}
                >
                  {chip}
                </button>
              ))}
            </div>
          )}
          {messages.length > 0 && (
            <div className="mt-4 space-y-3">
              {messages.map((message, index) => (
                <div key={index}>
                  <p className="text-xs font-semibold text-muted">
                    {message.role === 'user' ? sandboxCopy.customerLabel : sandboxCopy.botLabel}
                  </p>
                  <p className="mt-0.5 whitespace-pre-wrap text-sm leading-relaxed text-ink">
                    {message.text}
                  </p>
                </div>
              ))}
            </div>
          )}
          {error && (
            <InlineErrorBanner
              message={sandboxCopy.errorMessage}
              retryLabel={sandboxCopy.retryBtn}
              onRetry={() => void performRequest(messages)}
            />
          )}
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <div className="min-w-0 flex-1">
              <label htmlFor={`sandbox-input-${businessId}`} className={labelClass}>
                {sandboxCopy.inputLabel}
              </label>
              <input
                id={`sandbox-input-${businessId}`}
                type="text"
                value={input}
                disabled={sending}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') sendNew(input);
                }}
                placeholder={sandboxCopy.inputPlaceholder}
                className={inputClass}
              />
            </div>
            <button
              type="button"
              disabled={sending || !input.trim()}
              onClick={() => sendNew(input)}
              className={primaryBtnClass}
            >
              {sending ? sandboxCopy.sendingBtn : sandboxCopy.sendBtn}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/*
  GT-296: host for the Test your bot tab. The tab does not load price
  items on its own, so this wrapper loads them with the same guard and
  timeout pattern as the other sections and only then renders the
  sandbox, so its starter chips and empty note reflect the real sheet.
*/
function SandboxWithItems({
  copy,
  client,
  businessId,
  language,
  alwaysOpen = false,
}: {
  copy: DashCopy;
  client: SupabaseClient;
  businessId: string;
  language: SiteLanguage;
  alwaysOpen?: boolean;
}) {
  const [state, setState] = useState<LoadState>('loading');
  const [items, setItems] = useState<PriceSheetItemRow[]>([]);
  const guardRef = useRef<GenerationGuard | null>(null);
  if (!guardRef.current) guardRef.current = createGenerationGuard();

  const load = useCallback(async () => {
    const guard = guardRef.current as GenerationGuard;
    const token = guard.begin();
    const forBusiness = businessId;
    setState('loading');
    try {
      const rows = await withTimeout(listAllPriceItems(client, businessId));
      if (!guard.isLatest(token) || forBusiness !== businessId) return;
      setItems(rows);
      setState('ready');
    } catch {
      if (guard.isLatest(token)) setState('error');
    }
  }, [client, businessId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const guard = guardRef.current as GenerationGuard;
    return () => guard.invalidate();
  }, []);

  if (state !== 'ready') {
    return (
      <section aria-label={copy.real.sandbox.title} className={panelClass}>
        <h2 className="text-lg font-semibold text-ink">{copy.real.sandbox.title}</h2>
        <SectionStatus state={state} copy={copy} onRetry={() => void load()} section="priceSheet" />
      </section>
    );
  }
  return (
    <TestBotSandbox
      copy={copy}
      businessId={businessId}
      items={items}
      language={language}
      alwaysOpen={alwaysOpen}
    />
  );
}

interface ItemDraft {
  name: string;
  price: string;
  unit: string;
  group_label: string;
  description: string;
}

const emptyDraft: ItemDraft = { name: '', price: '', unit: '', group_label: '', description: '' };

function draftFromRow(row: PriceSheetItemRow): ItemDraft {
  return {
    name: row.name,
    price: String(row.price),
    unit: row.unit ?? '',
    group_label: row.group_label ?? '',
    description: row.description ?? '',
  };
}

function draftFields(draft: ItemDraft) {
  const price = parsePriceInput(draft.price);
  if (!draft.name.trim() || price === null) return null;
  return {
    name: draft.name.trim(),
    price,
    unit: draft.unit.trim() ? draft.unit.trim() : null,
    group_label: draft.group_label.trim() ? draft.group_label.trim() : null,
    description: draft.description.trim() ? draft.description.trim() : null,
  };
}

function DraftFields({
  draft,
  onChange,
  copy,
  idPrefix,
}: {
  draft: ItemDraft;
  onChange: (draft: ItemDraft) => void;
  copy: DashCopy;
  idPrefix: string;
}) {
  const set = (patch: Partial<ItemDraft>) => onChange({ ...draft, ...patch });
  const sheetCopy = copy.real.priceSheet;
  const fields: Array<{ key: keyof ItemDraft; label: string; placeholder?: string }> = [
    { key: 'name', label: sheetCopy.nameLabel, placeholder: sheetCopy.namePlaceholder },
    { key: 'price', label: sheetCopy.priceLabel, placeholder: sheetCopy.pricePlaceholder },
    { key: 'unit', label: sheetCopy.unitLabel, placeholder: sheetCopy.unitPlaceholder },
    { key: 'group_label', label: sheetCopy.groupLabel, placeholder: sheetCopy.groupPlaceholder },
    { key: 'description', label: sheetCopy.descriptionLabel },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {fields.map(({ key, label, placeholder }) => (
        <div key={key}>
          <label htmlFor={`${idPrefix}-${key}`} className={labelClass}>
            {label}
          </label>
          <input
            id={`${idPrefix}-${key}`}
            type="text"
            inputMode={key === 'price' ? 'decimal' : undefined}
            value={draft[key]}
            placeholder={placeholder}
            onChange={(e) => set({ [key]: e.target.value } as Partial<ItemDraft>)}
            className={`${inputClass} ${key === 'price' ? 'border-accent' : ''}`}
          />
        </div>
      ))}
    </div>
  );
}

function PriceSheetEditor({
  copy,
  client,
  businessId,
}: {
  copy: DashCopy;
  client: SupabaseClient;
  businessId: string;
}) {
  const [state, setState] = useState<LoadState>('loading');
  const [items, setItems] = useState<PriceSheetItemRow[]>([]);
  const [newDraft, setNewDraft] = useState<ItemDraft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<ItemDraft>(emptyDraft);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState(false);
  const sheetGuardRef = useRef<GenerationGuard | null>(null);
  if (!sheetGuardRef.current) sheetGuardRef.current = createGenerationGuard();

  const load = useCallback(async () => {
    const guard = sheetGuardRef.current as GenerationGuard;
    const token = guard.begin();
    const forBusiness = businessId;
    setState('loading');
    try {
      const rows = await withTimeout(listAllPriceItems(client, businessId));
      if (!guard.isLatest(token) || forBusiness !== businessId) return;
      setItems(rows);
      setState('ready');
    } catch {
      if (guard.isLatest(token)) setState('error');
    }
  }, [client, businessId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const guard = sheetGuardRef.current as GenerationGuard;
    return () => guard.invalidate();
  }, []);

  const runAction = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setActionError(false);
    try {
      await withTimeout(action());
      await load();
    } catch {
      setActionError(true);
    } finally {
      setBusy(false);
    }
  };

  const handleAdd = () => {
    const fields = draftFields(newDraft);
    if (!fields) return;
    void runAction(async () => {
      await createPriceItem(client, {
        business_id: businessId,
        ...fields,
        sort_order: items.length,
      });
      setNewDraft(emptyDraft);
    });
  };

  const handleSaveEdit = (id: string) => {
    const fields = draftFields(editDraft);
    if (!fields) return;
    void runAction(async () => {
      await updatePriceItem(client, businessId, id, fields);
      setEditingId(null);
    });
  };

  const handleMove = (item: PriceSheetItemRow, direction: 'up' | 'down') => {
    const updates = swapSortOrders(items, item.id, direction);
    if (!updates) return;
    void runAction(async () => {
      for (const update of updates) {
        await updatePriceItemSortOrder(client, businessId, update.id, update.sortOrder);
      }
    });
  };

  const handleLoadSample = () => {
    void runAction(async () => {
      for (const [index, sample] of SAMPLE_MENU_ITEMS.entries()) {
        await createPriceItem(client, {
          business_id: businessId,
          name: sample.name,
          price: sample.price,
          unit: sample.unit,
          group_label: sample.group_label,
          description: null,
          sort_order: index,
        });
      }
    });
  };

  const sheetCopy = copy.real.priceSheet;

  return (
    <section aria-label={sheetCopy.heading} className={panelClass}>
      <h2 className="text-lg font-semibold text-ink">{sheetCopy.heading}</h2>
      <SectionStatus state={state} copy={copy} onRetry={() => void load()} section="priceSheet" />
      <ActionErrorBanner show={actionError} copy={copy} />
      {state === 'ready' && (
        <div className="mt-2">
          {items.length === 0 && (
            <div className="py-3">
              <p className="text-sm text-muted">{sheetCopy.empty}</p>
              <p className="mt-2 text-sm text-muted">{sheetCopy.sampleNote}</p>
              <button
                type="button"
                onClick={handleLoadSample}
                disabled={busy}
                className={`${primaryBtnClass} mt-3`}
              >
                {sheetCopy.sampleLoadBtn}
              </button>
            </div>
          )}
          {items.map((item, index) => (
            <div key={item.id} className="border-t border-line py-4 first:border-t-0 first:pt-3">
              {editingId === item.id ? (
                <div className="space-y-3">
                  <DraftFields
                    draft={editDraft}
                    onChange={setEditDraft}
                    copy={copy}
                    idPrefix={`edit-${item.id}`}
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleSaveEdit(item.id)}
                      disabled={busy || !draftFields(editDraft)}
                      className={smallBtnClass}
                    >
                      {sheetCopy.saveBtn}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className={smallBtnClass}
                    >
                      {sheetCopy.cancelBtn}
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-semibold break-words ${item.is_active ? 'text-ink' : 'text-muted'}`}
                      >
                        {item.name}
                      </p>
                      {(item.group_label || item.unit || item.description) && (
                        <p className="mt-0.5 text-xs break-words text-muted">
                          {[item.group_label, item.unit, item.description]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(item.id);
                        setEditDraft(draftFromRow(item));
                      }}
                      aria-label={`${sheetCopy.editBtn}: ${item.name}`}
                      className="min-h-[44px] shrink-0 cursor-pointer rounded-md border border-line bg-surface px-2.5 py-1.5 font-mono text-sm font-semibold tabular-nums text-ink transition-colors duration-state ease-press hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      {formatPhpPrice(item.price)}
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs break-words text-muted">
                    {sheetCopy.botSaysPrefix} {buildBotQuoteLine(item)}
                  </p>
                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`mr-1 text-xs font-semibold ${item.is_active ? 'text-accent' : 'text-muted'}`}
                    >
                      {item.is_active ? sheetCopy.activeBadge : sheetCopy.inactiveBadge}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(item.id);
                        setEditDraft(draftFromRow(item));
                      }}
                      className={smallBtnClass}
                    >
                      {sheetCopy.editBtn}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runAction(async () => {
                          await setPriceItemActive(client, businessId, item.id, !item.is_active);
                        })
                      }
                      className={smallBtnClass}
                    >
                      {item.is_active ? sheetCopy.deactivateBtn : sheetCopy.activateBtn}
                    </button>
                    <button
                      type="button"
                      disabled={busy || index === 0}
                      onClick={() => handleMove(item, 'up')}
                      className={smallBtnClass}
                    >
                      {sheetCopy.moveUpBtn}
                    </button>
                    <button
                      type="button"
                      disabled={busy || index === items.length - 1}
                      onClick={() => handleMove(item, 'down')}
                      className={smallBtnClass}
                    >
                      {sheetCopy.moveDownBtn}
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}

          {/* GT-275: the dashed separator above the add form is
              removed (owner's decorative-line ban); the spacing
              alone now separates the form from the item list. */}
          <div className="mt-2 space-y-3 pt-4">
            <DraftFields draft={newDraft} onChange={setNewDraft} copy={copy} idPrefix="new-item" />
            <button
              type="button"
              onClick={handleAdd}
              disabled={busy || !draftFields(newDraft)}
              className={primaryBtnClass}
            >
              {sheetCopy.addBtn}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

/*
  GT-302: the owner's own web desk link. Until now nothing in the
  dashboard ever showed the /desk/<business.id> URL, so an owner had
  no way to find the page customers chat and book on. The panel sits
  at the head of the bookings view, where desk bookings land.

  GT-306: the panel now prefers the business's desk slug
  (database/016) when one is set, and carries the slug editor: the
  owner can set or change the short name here, with the format
  validated client-side (src/lib/deskSlug.ts mirrors the database
  CHECK) and a taken slug surfaced as its own error. The UUID link
  keeps working either way, which the saved note says out loud.
*/
function DeskLinkPanel({
  copy,
  client,
  business,
}: {
  copy: DashCopy;
  client: SupabaseClient;
  business: BusinessRow;
}) {
  const [copied, setCopied] = useState(false);
  const [slug, setSlug] = useState<string | null>(business.slug);
  const [slugInput, setSlugInput] = useState(business.slug ?? '');
  const [slugBusy, setSlugBusy] = useState(false);
  const [slugError, setSlugError] = useState<string | null>(null);
  const [slugSaved, setSlugSaved] = useState(false);
  const deskCopy = copy.real.deskLink;
  const url = deskUrlFor({ id: business.id, slug });
  const qr = useMemo(() => deskQrFor(url), [url]);
  const qrPath = useMemo(() => deskQrSvgPath(qr), [qr]);
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      // Clipboard can be unavailable in restricted contexts; the link
      // itself stays visible and tappable either way.
      setCopied(false);
    }
  };
  const handleSlugSuggest = () => {
    setSlugInput(suggestDeskSlug(business.name));
    setSlugError(null);
    setSlugSaved(false);
  };
  const handleSlugSave = async () => {
    if (slugBusy) return;
    const value = slugInput.trim();
    setSlugError(null);
    setSlugSaved(false);
    if (value && !isValidDeskSlug(value)) {
      setSlugError(deskCopy.slugInvalidError);
      return;
    }
    setSlugBusy(true);
    try {
      const updated = await updateBusinessSlug(client, business.id, value || null);
      setSlug(updated.slug);
      setSlugInput(updated.slug ?? '');
      setSlugSaved(true);
    } catch (err) {
      // The Postgres unique-violation code names the taken case; the
      // raw error is read directly here (not through withTimeout,
      // which would wrap it and lose the code).
      const code = (err as { code?: unknown } | null)?.code;
      setSlugError(code === '23505' ? deskCopy.slugTakenError : deskCopy.slugSaveError);
    } finally {
      setSlugBusy(false);
    }
  };
  return (
    <section aria-label={deskCopy.heading} className={panelClass}>
      <h2 className="text-lg font-semibold text-ink">{deskCopy.heading}</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">{deskCopy.body}</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="min-h-[44px] min-w-0 break-all rounded-md border border-line bg-canvas px-3 py-2.5 text-sm text-accent underline decoration-accent/40 underline-offset-2 transition-colors duration-state ease-press hover:border-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {url}
        </a>
        <button type="button" onClick={() => void handleCopy()} className={smallBtnClass}>
          {copied ? deskCopy.copiedLabel : deskCopy.copyLabel}
        </button>
      </div>
      <div className="mt-5 border-t border-line pt-4">
        <h3 className="text-base font-semibold text-ink">{deskCopy.qrHeading}</h3>
        <p className="mt-1 text-sm leading-relaxed text-muted">{deskCopy.qrBody}</p>
        <div className="qr-standee-card mt-3 w-full max-w-[280px] bg-white p-5 text-center text-black">
          <p className="text-lg font-bold leading-tight">{business.name}</p>
          <svg
            viewBox={`0 0 ${qr.size} ${qr.size}`}
            role="img"
            aria-label={url}
            className="mx-auto mt-3 block h-auto w-full max-w-[220px]"
            shapeRendering="crispEdges"
          >
            <rect width={qr.size} height={qr.size} fill="#ffffff" />
            <path d={qrPath} fill="#000000" />
          </svg>
          <p className="mt-3 break-all font-mono text-sm font-semibold">{url}</p>
          {slug && <p className="mt-1 break-all font-mono text-xs">{slug}</p>}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => window.print()} className={smallBtnClass}>
            {deskCopy.qrPrintBtn}
          </button>
          <p className="text-sm text-muted">{deskCopy.qrSlugNote}</p>
        </div>
      </div>
      <div className="mt-5 border-t border-line pt-4">
        <label htmlFor="desk-slug-input" className={labelClass}>
          {deskCopy.slugLabel}
        </label>
        <div className="mt-1.5 flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted">chatsuki.vercel.app/desk/</span>
          <input
            id="desk-slug-input"
            type="text"
            value={slugInput}
            onChange={(e) => {
              setSlugInput(e.target.value);
              setSlugSaved(false);
            }}
            placeholder={deskCopy.slugPlaceholder}
            className="min-h-[44px] min-w-0 flex-1 rounded-md border border-field bg-canvas px-3 py-2 text-base text-ink focus:border-accent focus:outline-2 focus:outline-offset-2 focus:outline-accent transition-colors duration-state ease-press"
          />
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleSlugSave()}
            disabled={slugBusy}
            className={smallBtnClass}
          >
            {deskCopy.slugSaveBtn}
          </button>
          <button
            type="button"
            onClick={handleSlugSuggest}
            disabled={slugBusy}
            className={smallBtnClass}
          >
            {deskCopy.slugSuggestBtn}
          </button>
        </div>
        {slugError && (
          <p role="alert" className="mt-2 text-sm text-accent">
            {slugError}
          </p>
        )}
        {slugSaved && !slugError && (
          <p className="mt-2 text-sm text-muted">{deskCopy.slugSavedNote}</p>
        )}
      </div>
    </section>
  );
}

/*
  GT-328: the Agent API panel. A small signpost: it names the Agent
  API and the MCP connector and links to the public Developers page.
  GT-331: key management itself now lives in the AI Agent Access
  section below (AgentAccessSection); this signpost stays as the
  short introduction beside the other setup panels.
*/
function AgentApiPanel({ copy }: { copy: DashCopy }) {
  const agentCopy = copy.real.agentApi;
  return (
    <section aria-label={agentCopy.heading} className={panelClass}>
      <h2 className="text-lg font-semibold text-ink">{agentCopy.heading}</h2>
      <p className="mt-2 text-sm leading-relaxed text-muted">{agentCopy.body}</p>
      <a
        href="/developers"
        className={`${ghostBtnClass} mt-4 inline-flex items-center`}
      >
        {agentCopy.linkLabel}
      </a>
    </section>
  );
}

/*
  GT-331: the AI Agent Access section. The signed-in owner creates
  and revokes Agent API keys for their own business here
  (src/lib/agentKeys.ts, scoped by database/022). A created key's
  raw value exists in this component's state only until the owner
  dismisses it: it is rendered once, in a read-only field with a
  copy button, next to the warning that it will not be shown again.
  The MCP block reuses the exact server URL and configuration shape
  published on the Developers page (public/developers.html), with
  the placeholder where the owner pastes their key.
*/
const MCP_CONFIG_SNIPPET = `{
  "mcpServers": {
    "chatsuki": {
      "url": "https://chatsuki.vercel.app/api/agent/mcp",
      "headers": {
        "Authorization": "Bearer <your key>"
      }
    }
  }
}`;

function AgentAccessSection({
  copy,
  client,
  businessId,
}: {
  copy: DashCopy;
  client: SupabaseClient;
  businessId: string;
}) {
  const [state, setState] = useState<LoadState>('loading');
  const [keys, setKeys] = useState<AgentApiKeyRow[]>([]);
  const [labelInput, setLabelInput] = useState('');
  const [creating, setCreating] = useState(false);
  const [rawKey, setRawKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirmRevokeId, setConfirmRevokeId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState(false);
  const agentCopy = copy.real.agentApi;
  const guardRef = useRef<GenerationGuard | null>(null);
  if (!guardRef.current) guardRef.current = createGenerationGuard();

  const load = useCallback(async () => {
    const guard = guardRef.current as GenerationGuard;
    const token = guard.begin();
    setState('loading');
    try {
      const rows = await withTimeout(listAgentKeys(client, businessId));
      if (!guard.isLatest(token)) return;
      setKeys(rows);
      setState('ready');
    } catch {
      if (guard.isLatest(token)) setState('error');
    }
  }, [client, businessId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const guard = guardRef.current as GenerationGuard;
    return () => guard.invalidate();
  }, []);

  const handleCreate = async () => {
    if (creating) return;
    setCreating(true);
    setActionError(false);
    setRawKey(null);
    setCopied(false);
    try {
      const created = await withTimeout(
        createAgentKey(client, businessId, labelInput.trim() || null),
      );
      setKeys((rows) => [created.key, ...rows]);
      setRawKey(created.rawKey);
      setLabelInput('');
    } catch {
      setActionError(true);
    } finally {
      setCreating(false);
    }
  };

  const handleCopyRawKey = async () => {
    if (!rawKey) return;
    try {
      await navigator.clipboard.writeText(rawKey);
      setCopied(true);
    } catch {
      // Clipboard can be unavailable in restricted contexts; the key
      // itself stays visible in the read-only field either way.
      setCopied(false);
    }
  };

  const handleRevoke = async (key: AgentApiKeyRow) => {
    if (busyId) return;
    setBusyId(key.id);
    setActionError(false);
    try {
      const updated = await withTimeout(revokeAgentKey(client, key.id));
      setKeys((rows) => rows.map((row) => (row.id === updated.id ? updated : row)));
      setConfirmRevokeId(null);
    } catch {
      setActionError(true);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <section aria-label={agentCopy.keysHeading} className={panelClass}>
        <h2 className="text-lg font-semibold text-ink">{agentCopy.keysHeading}</h2>
        <SectionStatus
          state={state}
          copy={copy}
          onRetry={() => void load()}
          section="agentAccess"
        />
        <ActionErrorBanner show={actionError} copy={copy} />
        {state === 'ready' && (
          <div className="mt-2">
            {keys.length === 0 && (
              <p className="py-3 text-sm text-muted">{agentCopy.keysEmpty}</p>
            )}
            {keys.map((key) => {
              const revoked = key.revoked_at !== null;
              return (
                <div key={key.id} className="border-t border-line py-4 first:border-t-0">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">
                        {key.label ?? agentCopy.untitledKeyLabel} ·{' '}
                        {revoked ? agentCopy.statusRevokedLabel : agentCopy.statusActiveLabel}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {agentCopy.createdLabel} · {formatScheduledFor(key.created_at)}
                      </p>
                      <p className="mt-0.5 text-xs text-muted">
                        {agentCopy.lastUsedLabel} ·{' '}
                        {key.last_used_at
                          ? formatScheduledFor(key.last_used_at)
                          : agentCopy.neverUsedLabel}
                      </p>
                    </div>
                    {!revoked &&
                      (confirmRevokeId === key.id ? (
                        <div className="flex shrink-0 flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void handleRevoke(key)}
                            disabled={busyId === key.id}
                            className={smallBtnClass}
                          >
                            {agentCopy.revokeConfirmBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRevokeId(null)}
                            disabled={busyId === key.id}
                            className={smallBtnClass}
                          >
                            {agentCopy.cancelBtn}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRevokeId(key.id)}
                          disabled={busyId === key.id}
                          className={`${smallBtnClass} shrink-0`}
                        >
                          {agentCopy.revokeBtn}
                        </button>
                      ))}
                  </div>
                </div>
              );
            })}

            <div className="mt-5">
              <label htmlFor="agent-key-label-input" className={labelClass}>
                {agentCopy.labelLabel}
              </label>
              <input
                id="agent-key-label-input"
                type="text"
                value={labelInput}
                onChange={(e) => setLabelInput(e.target.value)}
                placeholder={agentCopy.labelPlaceholder}
                className={inputClass}
              />
            </div>
            <div className="mt-2">
              <button
                type="button"
                onClick={() => void handleCreate()}
                disabled={creating}
                className={smallBtnClass}
              >
                {agentCopy.createBtn}
              </button>
            </div>

            {rawKey && (
              <div className="mt-5 border border-line bg-canvas p-4">
                <h3 className="text-sm font-semibold text-ink">{agentCopy.createdHeading}</h3>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    value={rawKey}
                    aria-label={agentCopy.createdHeading}
                    onFocus={(e) => e.target.select()}
                    className="min-h-[44px] min-w-0 flex-1 rounded-md border border-field bg-card px-3 py-2 font-mono text-sm text-ink focus:border-accent focus:outline-2 focus:outline-offset-2 focus:outline-accent"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyRawKey()}
                    className={smallBtnClass}
                  >
                    {copied ? agentCopy.copiedLabel : agentCopy.copyLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRawKey(null);
                      setCopied(false);
                    }}
                    className={smallBtnClass}
                  >
                    {agentCopy.doneBtn}
                  </button>
                </div>
                <p role="alert" className="mt-2 text-sm text-accent">
                  {agentCopy.createdWarning}
                </p>
              </div>
            )}
          </div>
        )}
      </section>

      <section aria-label={agentCopy.mcpHeading} className={panelClass}>
        <h2 className="text-lg font-semibold text-ink">{agentCopy.mcpHeading}</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted">{agentCopy.mcpBody}</p>
        <pre className="mt-3 overflow-x-auto rounded-md border border-line bg-canvas p-3 font-mono text-xs leading-relaxed text-ink">
          {MCP_CONFIG_SNIPPET}
        </pre>
        <a
          href="/developers"
          className={`${ghostBtnClass} mt-4 inline-flex items-center`}
        >
          {agentCopy.linkLabel}
        </a>
      </section>
    </div>
  );
}

/*
  GT-306: the owner's deposit panel. Once the owner has a pilot
  order of their own (placed through /api/pilot, which stamps
  owner_id), this panel shows the deposit instructions and takes the
  payment reference number the customer got from their transfer,
  saving it to the order through the owner RPC (database/016). The
  paid state is read-only here: only an operator marks a deposit
  paid, from the pipeline. No payment account is named anywhere in
  the copy: the team confirms the receiving account during setup,
  and the instructions say exactly that.
*/
function DepositPanel({
  copy,
  client,
  userId,
}: {
  copy: DashCopy;
  client: SupabaseClient;
  userId: string;
}) {
  const [order, setOrder] = useState<OrderRow | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [referenceInput, setReferenceInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const [saved, setSaved] = useState(false);
  const depositCopy = copy.real.deposit;
  const guardRef = useRef<GenerationGuard | null>(null);
  if (!guardRef.current) guardRef.current = createGenerationGuard();

  const load = useCallback(async () => {
    const guard = guardRef.current as GenerationGuard;
    const token = guard.begin();
    try {
      const rows = await withTimeout(listOwnOrders(client, userId));
      if (!guard.isLatest(token)) return;
      const pilotOrder = rows.find((row) => row.deposit_due !== null) ?? null;
      setOrder(pilotOrder);
      if (pilotOrder?.payment_reference) {
        setReferenceInput(pilotOrder.payment_reference);
      }
    } catch {
      if (guard.isLatest(token)) setOrder(null);
    } finally {
      if (guard.isLatest(token)) setLoaded(true);
    }
  }, [client, userId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const guard = guardRef.current as GenerationGuard;
    return () => guard.invalidate();
  }, []);

  if (!loaded || !order) return null;

  const paid = order.deposit_paid_at !== null;

  const handleSaveReference = async () => {
    const reference = referenceInput.trim();
    if (!reference || busy || paid) return;
    setBusy(true);
    setSaveError(false);
    setSaved(false);
    try {
      await saveOrderPaymentReference(client, order.id, reference);
      setOrder({ ...order, payment_reference: reference });
      setSaved(true);
    } catch {
      setSaveError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-label={depositCopy.heading} className={panelClass}>
      <h2 className="text-lg font-semibold text-ink">{depositCopy.heading}</h2>
      <p className="mt-2 text-sm text-muted">
        {formatPhpPrice(order.deposit_due ?? 0)} · {formatScheduledFor(order.created_at)}
      </p>
      {paid ? (
        <div className="mt-3 space-y-1">
          <p className="text-sm font-semibold text-ink">
            {depositCopy.paidLabel} · {formatScheduledFor(order.deposit_paid_at as string)}
          </p>
          {order.payment_reference && (
            <p className="text-sm break-words text-muted">
              {copy.real.pipeline.depositReferenceLabel}: {order.payment_reference}
            </p>
          )}
        </div>
      ) : (
        <div className="mt-3">
          <p className="text-sm leading-relaxed text-muted">{depositCopy.body}</p>
          <p className="mt-2 text-sm font-semibold text-ink">{depositCopy.awaitingLabel}</p>
          <div className="mt-3">
            <label htmlFor="deposit-reference-input" className={labelClass}>
              {depositCopy.referenceLabel}
            </label>
            <input
              id="deposit-reference-input"
              type="text"
              value={referenceInput}
              onChange={(e) => {
                setReferenceInput(e.target.value);
                setSaved(false);
              }}
              placeholder={depositCopy.referencePlaceholder}
              className={inputClass}
            />
          </div>
          <div className="mt-2">
            <button
              type="button"
              onClick={() => void handleSaveReference()}
              disabled={busy || !referenceInput.trim()}
              className={smallBtnClass}
            >
              {depositCopy.saveBtn}
            </button>
          </div>
          {saveError && (
            <p role="alert" className="mt-2 text-sm text-accent">
              {depositCopy.saveError}
            </p>
          )}
          {saved && !saveError && (
            <p className="mt-2 text-sm text-muted">{depositCopy.savedNote}</p>
          )}
        </div>
      )}
    </section>
  );
}

const BOOKING_FILTERS: Array<BookingStatus | 'all'> = [
  'all',
  'pending',
  'confirmed',
  'cancelled',
  'no_show',
  'completed',
];

const BOOKING_STATUSES: BookingStatus[] = [
  'pending',
  'confirmed',
  'cancelled',
  'no_show',
  'completed',
];

function BookingsRegister({
  copy,
  language,
  client,
  businessId,
  businessName,
}: {
  copy: DashCopy;
  language: SiteLanguage;
  client: SupabaseClient;
  businessId: string;
  businessName: string;
}) {
  const [filter, setFilter] = useState<BookingStatus | 'all'>('all');
  const [state, setState] = useState<LoadState>('loading');
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState(false);
  const [cancelArmId, setCancelArmId] = useState<string | null>(null);
  const [copiedReminderId, setCopiedReminderId] = useState<string | null>(null);
  const bookingsGuardRef = useRef<GenerationGuard | null>(null);
  if (!bookingsGuardRef.current) bookingsGuardRef.current = createGenerationGuard();

  // All rows load unfiltered so the per-status counts in the filter
  // chips are true totals; the chips then filter the loaded rows.
  const load = useCallback(async () => {
    const guard = bookingsGuardRef.current as GenerationGuard;
    const token = guard.begin();
    const forBusiness = businessId;
    setState('loading');
    try {
      const rows = await withTimeout(listBookings(client, businessId));
      if (!guard.isLatest(token) || forBusiness !== businessId) return;
      setBookings(rows);
      setState('ready');
    } catch {
      if (guard.isLatest(token)) setState('error');
    }
  }, [client, businessId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const guard = bookingsGuardRef.current as GenerationGuard;
    return () => guard.invalidate();
  }, []);

  const bookingsCopy = copy.real.bookings;
  const statusLabel = (value: BookingStatus): string => {
    switch (value) {
      case 'pending':
        return bookingsCopy.statusPending;
      case 'confirmed':
        return bookingsCopy.statusConfirmed;
      case 'cancelled':
        return bookingsCopy.statusCancelled;
      case 'no_show':
        return bookingsCopy.statusNoShow;
      case 'completed':
        return bookingsCopy.statusCompleted;
    }
  };
  const filterLabel = (value: BookingStatus | 'all'): string =>
    value === 'all' ? bookingsCopy.filterAll : statusLabel(value);

  const countFor = (value: BookingStatus | 'all'): number =>
    value === 'all'
      ? bookings.length
      : bookings.filter((booking) => booking.status === value).length;

  const handleStatusChange = async (booking: BookingRow, status: BookingStatus) => {
    if (busyId) return;
    setBusyId(booking.id);
    setActionError(false);
    try {
      const updated = await withTimeout(updateBookingStatus(client, booking.id, status));
      setBookings((rows) => rows.map((row) => (row.id === updated.id ? updated : row)));
    } catch {
      setActionError(true);
    } finally {
      setBusyId(null);
    }
  };

  const receiptLine = (label: string, delivered: boolean) => (
    <span className="inline-flex items-center gap-1.5">
      <strong className="text-ink">{label}</strong>
      <span className={delivered ? 'text-accent' : 'text-muted'}>
        {delivered ? bookingsCopy.delivered : bookingsCopy.notSent}
      </span>
    </span>
  );

  const visibleBookings =
    filter === 'all' ? bookings : bookings.filter((booking) => booking.status === filter);
  const days = buildRegisterDays(visibleBookings);
  /* Cycle 2 Phase B: queue, strip, chips, and register all read the
     same bookings array, so their counts cannot drift. */
  const attentionQueue = needsAttentionBookings(bookings);
  const ownerNumbers = ownerBookingNumbers(bookings);

  const handleCopyReminder = async (booking: BookingRow) => {
    const text = buildReminderText(booking, businessName);
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReminderId(booking.id);
    } catch {
      setActionError(true);
    }
  };

  const reminderButton = (booking: BookingRow) =>
    buildReminderText(booking, businessName) ? (
      <button
        type="button"
        onClick={() => void handleCopyReminder(booking)}
        className={smallBtnClass}
      >
        {copiedReminderId === booking.id
          ? bookingsCopy.reminderCopiedLabel
          : bookingsCopy.copyReminderBtn}
      </button>
    ) : null;

  return (
    <section aria-label={bookingsCopy.heading}>
      {state === 'ready' && (
        <>
          <div className="grid grid-cols-3 gap-3">
            {[
              [ownerNumbers.receivedLast7Days, bookingsCopy.stripReceivedLabel],
              [ownerNumbers.pendingWaiting, bookingsCopy.stripWaitingLabel],
              [ownerNumbers.confirmedUpcoming, bookingsCopy.stripUpcomingLabel],
            ].map(([value, label]) => (
              <div key={label as string} aria-label={`${label}: ${value}`}>
                <p className="text-2xl font-semibold tabular-nums text-ink">{value}</p>
                <p className="mt-0.5 text-xs text-muted">{label}</p>
              </div>
            ))}
          </div>
          <h2 className="mt-8 text-xl font-semibold text-ink">
            {bookingsCopy.needsAttentionHeading} · {attentionQueue.length}
          </h2>
          <p className="mt-1 text-xs text-muted">{bookingsCopy.needsAttentionRule}</p>
          {attentionQueue.length === 0 ? (
            <p className="mt-3 text-sm text-muted">{bookingsCopy.needsAttentionEmpty}</p>
          ) : (
            <div className="mt-3 border border-line bg-card">
              {attentionQueue.map((booking) => (
                <div
                  key={booking.id}
                  className="flex min-h-[44px] flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-4 py-3 first:border-t-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">
                      {booking.customer_name ?? booking.service_name}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {booking.service_name} ·{' '}
                      {formatScheduledFor(booking.scheduled_for) ?? bookingsCopy.notScheduled}
                    </p>
                  </div>
                  <StatusStamp status={booking.status} label={statusLabel(booking.status)} />
                  {booking.status === 'pending' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === booking.id}
                        onClick={() => void handleStatusChange(booking, 'confirmed')}
                        className={primaryBtnClass}
                      >
                        {bookingsCopy.confirmBtn}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === booking.id}
                        onClick={() => {
                          if (cancelArmId === booking.id) {
                            setCancelArmId(null);
                            void handleStatusChange(booking, 'cancelled');
                          } else {
                            setCancelArmId(booking.id);
                          }
                        }}
                        className={`${smallBtnClass} shrink-0 whitespace-nowrap`}
                      >
                        {cancelArmId === booking.id
                          ? bookingsCopy.cancelConfirmBtn
                          : bookingsCopy.cancelBtn}
                      </button>
                    </>
                  )}
                  {reminderButton(booking)}
                </div>
              ))}
            </div>
          )}
        </>
      )}
      <h2 className="mt-10 text-xl font-semibold text-ink">{bookingsCopy.heading}</h2>
      <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label={bookingsCopy.heading}>
        {BOOKING_FILTERS.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            aria-pressed={filter === value}
            className={`min-h-[44px] cursor-pointer rounded-md border px-3 py-2 text-xs font-semibold transition-[background-color,border-color,color] duration-state ease-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              filter === value
                ? 'border-accent/65 bg-surface text-accent'
                : 'border-line bg-card text-muted hover:text-ink'
            }`}
          >
            {filterLabel(value)} · {countFor(value)}
          </button>
        ))}
      </div>
      <div className="mt-3">
        <SectionStatus state={state} copy={copy} onRetry={() => void load()} section="bookings" />
      </div>
      <ActionErrorBanner show={actionError} copy={copy} />
      {state === 'ready' && (
        <div className="mt-2 border border-line bg-card">
          <div className="hidden grid-cols-[92px_minmax(0,1fr)_minmax(0,1fr)_auto] gap-3 border-b border-line px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-wide text-muted sm:grid">
            <span>{bookingsCopy.colTime}</span>
            <span>{bookingsCopy.colName}</span>
            <span>{bookingsCopy.colService}</span>
            <span className="text-right">{bookingsCopy.colStatus}</span>
          </div>
          {/* GT-275: the ruled-paper background lines in the empty
              state are removed (owner's decorative-line ban). */}
          {visibleBookings.length === 0 && (
            <div className="flex min-h-[180px] items-center justify-center px-6 py-10">
              <p className="bg-card px-3 text-center font-mono text-sm text-muted">
                {bookingsCopy.empty}
              </p>
            </div>
          )}
          {days.map((day) => (
            <Fragment key={day.key}>
              {/* GT-275: the day label stands alone now; the hairline
                  that trailed it is removed (owner's decorative-line
                  ban). The label alone carries the day grouping. */}
              <div className="flex items-center gap-3 px-4 pb-1 pt-4">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wide text-muted">
                  {day.isToday ? bookingsCopy.todayLabel : formatDayHeading(day.date, language)}
                </p>
              </div>
              {day.bookings.map((booking) => {
                const receipts = bookingReceiptStates(booking);
                const expanded = expandedId === booking.id;
                return (
                  <div key={booking.id} className="border-t border-line">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : booking.id)}
                      aria-expanded={expanded}
                      className="grid w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 text-left transition-colors duration-state ease-press hover:bg-surface/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent sm:grid-cols-[92px_minmax(0,1fr)_minmax(0,1fr)_auto]"
                    >
                      <span className="hidden font-mono text-xs tabular-nums text-muted sm:block">
                        {formatRegisterTime(booking.scheduled_for) ?? bookingsCopy.notScheduled}
                      </span>
                      <span className="min-w-0 sm:hidden">
                        <span className="flex items-baseline gap-2">
                          <span className="shrink-0 font-mono text-xs tabular-nums text-muted">
                            {formatRegisterTime(booking.scheduled_for) ??
                              bookingsCopy.notScheduled}
                          </span>
                          <span className="truncate text-sm font-semibold text-ink">
                            {booking.customer_name ?? booking.service_name}
                          </span>
                        </span>
                        <span className="mt-0.5 block truncate text-xs text-muted">
                          {booking.service_name}
                        </span>
                      </span>
                      <span className="hidden min-w-0 truncate text-sm font-semibold text-ink sm:block">
                        {booking.customer_name ?? booking.service_name}
                      </span>
                      <span className="hidden min-w-0 truncate text-sm text-muted sm:block">
                        {booking.service_name}
                      </span>
                      <span className="justify-self-end">
                        <StatusStamp status={booking.status} label={statusLabel(booking.status)} />
                      </span>
                    </button>
                    {/* GT-275: the dashed rule above the expanded
                        detail is removed (owner's decorative-line
                        ban); the row's own border and the detail's
                        padding carry the separation. */}
                    {expanded && (
                      <div className="px-4 py-3">
                        <p className="text-xs text-muted">
                          {[booking.customer_name, booking.customer_mobile]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        <p className="mt-1 text-xs text-muted">
                          {booking.service_name} ·{' '}
                          {formatScheduledFor(booking.scheduled_for) ?? bookingsCopy.notScheduled}
                        </p>
                        {/* GT-302: the desk writes the contact, the
                            preferred schedule, the party size, and the
                            visitor's own notes into bookings.notes;
                            until now the register never rendered the
                            field, so owners could not see them. The
                            lines are shown as written. */}
                        {booking.notes && (
                          <div className="mt-2">
                            <p className="text-xs font-semibold text-ink">
                              {bookingsCopy.notesLabel}
                            </p>
                            <p className="mt-0.5 whitespace-pre-line text-xs leading-relaxed text-muted">
                              {booking.notes}
                            </p>
                          </div>
                        )}
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                          {receiptLine(bookingsCopy.calendarLabel, receipts.calendar)}
                          {receiptLine(bookingsCopy.sheetLabel, receipts.sheet)}
                          {receiptLine(bookingsCopy.telegramLabel, receipts.telegram)}
                        </div>
                        <p className="mt-1 text-xs text-muted">
                          Calendar events, sheet rows, and Telegram alerts are not part of the
                          current setup.
                        </p>
                        {buildReminderText(booking, businessName) && (
                          <div className="mt-3">{reminderButton(booking)}</div>
                        )}
                        <div className="mt-3 max-w-xs">
                          <label
                            htmlFor={`booking-status-${booking.id}`}
                            className={labelClass}
                          >
                            {bookingsCopy.statusSelectLabel}
                          </label>
                          <select
                            id={`booking-status-${booking.id}`}
                            value={booking.status}
                            disabled={busyId === booking.id}
                            onChange={(e) =>
                              void handleStatusChange(
                                booking,
                                e.target.value as BookingStatus,
                              )
                            }
                            className={inputClass}
                          >
                            {BOOKING_STATUSES.map((value) => (
                              <option key={value} value={value}>
                                {statusLabel(value)}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </Fragment>
          ))}
        </div>
      )}
    </section>
  );
}

const PIPELINE_STATUSES: PipelineStatus[] = [
  'new',
  'confirmed',
  'follow_up',
  'no_show',
  'closed',
];

const pipelineChipClass =
  'inline-flex min-h-[44px] items-center rounded-md border border-line bg-card px-3 py-2 text-xs font-semibold text-muted';

function PipelineSection({ copy, client }: { copy: DashCopy; client: SupabaseClient }) {
  const [state, setState] = useState<LoadState>('loading');
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState(false);
  const pipelineGuardRef = useRef<GenerationGuard | null>(null);
  if (!pipelineGuardRef.current) pipelineGuardRef.current = createGenerationGuard();

  const pipe = copy.real.pipeline;

  const load = useCallback(async () => {
    const guard = pipelineGuardRef.current as GenerationGuard;
    const token = guard.begin();
    setState('loading');
    try {
      const [leadRows, orderRows] = await withTimeout(
        Promise.all([listLeads(client), listOrders(client)]),
      );
      if (!guard.isLatest(token)) return;
      setLeads(leadRows);
      setOrders(orderRows);
      setState('ready');
    } catch {
      if (guard.isLatest(token)) setState('error');
    }
  }, [client]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const guard = pipelineGuardRef.current as GenerationGuard;
    return () => guard.invalidate();
  }, []);

  const statusLabel = (value: PipelineStatus): string => {
    switch (value) {
      case 'new':
        return pipe.statusNew;
      case 'confirmed':
        return pipe.statusConfirmed;
      case 'follow_up':
        return pipe.statusFollowUp;
      case 'no_show':
        return pipe.statusNoShow;
      case 'closed':
        return pipe.statusClosed;
    }
  };

  const countChips = (rows: Array<{ status: PipelineStatus }>) => (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {PIPELINE_STATUSES.map((value) => (
        <span key={value} className={pipelineChipClass}>
          {statusLabel(value)} · {rows.filter((row) => row.status === value).length}
        </span>
      ))}
    </div>
  );

  const handleLeadStatus = async (lead: LeadRow, status: PipelineStatus) => {
    if (busyId) return;
    setBusyId(lead.id);
    setActionError(false);
    try {
      const updated = await withTimeout(updateLeadStatus(client, lead.id, status));
      setLeads((rows) => rows.map((row) => (row.id === updated.id ? updated : row)));
    } catch {
      setActionError(true);
    } finally {
      setBusyId(null);
    }
  };

  const handleOrderStatus = async (order: OrderRow, status: PipelineStatus) => {
    if (busyId) return;
    setBusyId(order.id);
    setActionError(false);
    try {
      const updated = await withTimeout(updateOrderStatus(client, order.id, status));
      setOrders((rows) => rows.map((row) => (row.id === updated.id ? updated : row)));
    } catch {
      setActionError(true);
    } finally {
      setBusyId(null);
    }
  };

  /* GT-306: operator deposit verification (database/016). */
  const handleMarkDepositPaid = async (order: OrderRow) => {
    if (busyId) return;
    setBusyId(order.id);
    setActionError(false);
    try {
      const updated = await withTimeout(
        markOrderDepositPaid(client, order.id, new Date().toISOString()),
      );
      setOrders((rows) => rows.map((row) => (row.id === updated.id ? updated : row)));
    } catch {
      setActionError(true);
    } finally {
      setBusyId(null);
    }
  };

  const statusSelect = (
    id: string,
    value: PipelineStatus,
    onChange: (status: PipelineStatus) => void,
  ) => (
    <div className="w-full shrink-0 sm:w-52">
      <label htmlFor={`pipeline-status-${id}`} className={labelClass}>
        {pipe.statusSelectLabel}
      </label>
      <select
        id={`pipeline-status-${id}`}
        value={value}
        disabled={busyId === id}
        onChange={(e) => onChange(e.target.value as PipelineStatus)}
        className={inputClass}
      >
        {PIPELINE_STATUSES.map((option) => (
          <option key={option} value={option}>
            {statusLabel(option)}
          </option>
        ))}
      </select>
    </div>
  );

  const planLabel = (plan: string): string =>
    plan === 'pilot' ? pipe.planPilot : plan === 'regular' ? pipe.planRegular : plan;

  return (
    <section aria-label={pipe.heading} className={panelClass}>
      <h2 className="text-lg font-semibold text-ink">{pipe.heading}</h2>
      <SectionStatus state={state} copy={copy} onRetry={() => void load()} section="pipeline" />
      <ActionErrorBanner show={actionError} copy={copy} />
      {state === 'ready' && (
        <div className="mt-2">
          <h3 className="pt-3 text-sm font-semibold text-ink">{pipe.leadsHeading}</h3>
          {countChips(leads)}
          {leads.length === 0 && <p className="py-3 text-sm text-muted">{pipe.leadsEmpty}</p>}
          {leads.map((lead) => (
            <div key={lead.id} className="border-t border-line py-4 first:border-t-0">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">
                    {lead.name ?? lead.mobile ?? pipe.leadsHeading}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {[lead.mobile, lead.business_type, lead.schedule]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {formatScheduledFor(lead.created_at)}
                  </p>
                </div>
                {statusSelect(lead.id, lead.status, (status) =>
                  void handleLeadStatus(lead, status),
                )}
              </div>
            </div>
          ))}

          <h3 className="pt-5 text-sm font-semibold text-ink">{pipe.ordersHeading}</h3>
          {countChips(orders)}
          {orders.length === 0 && <p className="py-3 text-sm text-muted">{pipe.ordersEmpty}</p>}
          {orders.map((order) => (
            <div key={order.id} className="border-t border-line py-4 first:border-t-0">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">
                    {order.contact_name ?? order.business_name ?? pipe.ordersHeading}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {[order.mobile, order.business_name ?? order.business_type]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    {planLabel(order.plan)} · {formatPhpPrice(order.plan_price)} ·{' '}
                    {formatScheduledFor(order.created_at)}
                  </p>
                  {order.deposit_due !== null && (
                    <p className="mt-0.5 text-xs text-muted">
                      {pipe.depositReferenceLabel}:{' '}
                      {order.payment_reference ?? pipe.depositNone} ·{' '}
                      {order.deposit_paid_at
                        ? `${pipe.depositPaidLabel} · ${formatScheduledFor(order.deposit_paid_at)}`
                        : pipe.depositAwaiting}
                    </p>
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  {statusSelect(order.id, order.status, (status) =>
                    void handleOrderStatus(order, status),
                  )}
                  {order.deposit_due !== null && !order.deposit_paid_at && (
                    <button
                      type="button"
                      onClick={() => void handleMarkDepositPaid(order)}
                      disabled={busyId === order.id}
                      className={smallBtnClass}
                    >
                      {pipe.markDepositPaidBtn}
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

import { Fragment, useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Bell, Calendar, MessageSquare } from 'lucide-react';
import type { LoginPlan, SiteCopy, SiteLanguage } from '../../i18n/copy';
import {
  createBusiness,
  createPriceItem,
  disconnectConnection,
  getOwnBusiness,
  listAllPriceItems,
  listBookings,
  listConnections,
  listLeads,
  listOrders,
  setPriceItemActive,
  updateBookingStatus,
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
  bookingReceiptStates,
  buildBotQuoteLine,
  buildRegisterDays,
  connectionsToCardStates,
  countConnectedCards,
  formatDayHeading,
  formatRegisterTime,
  formatScheduledFor,
  parsePriceInput,
  swapSortOrders,
  type ConnectionCardState,
} from '../../lib/dashboardModel';
import { formatPhpPrice } from '../../utils/demoBot';
import {
  ConfirmPilotPanel,
  RailNav,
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
  'mt-1.5 min-h-[44px] w-full rounded-md border border-line bg-canvas px-3 py-2 text-base text-ink focus:border-accent focus:outline-none transition-colors duration-state ease-press';
const labelClass = 'block text-xs font-medium text-muted';
const primaryBtnClass =
  'min-h-[46px] min-w-[44px] rounded-md bg-accent px-5 py-2.5 text-xs font-semibold text-accent-ink hover:bg-accent-hover active:translate-y-[1px] active:scale-[0.98] transition-[background-color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60 disabled:cursor-not-allowed';
const ghostBtnClass =
  'min-h-[46px] min-w-[44px] rounded-md border border-line bg-card px-5 py-2.5 text-xs font-semibold text-ink hover:border-accent/60 active:scale-[0.98] transition-[border-color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60 disabled:cursor-not-allowed';
const smallBtnClass =
  'min-h-[44px] rounded-md border border-line bg-card px-3 py-2 text-xs font-semibold text-ink hover:border-accent/60 active:scale-[0.98] transition-[border-color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed';
const panelClass = 'border border-line bg-card p-5 sm:p-6';

function SectionStatus({
  state,
  copy,
  onRetry,
}: {
  state: LoadState;
  copy: DashCopy;
  onRetry: () => void;
}) {
  if (state === 'loading') {
    return <p className="text-sm text-muted">{copy.real.loading}</p>;
  }
  if (state === 'error') {
    return (
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-ink" role="alert">
          {copy.real.loadError}
        </p>
        <button type="button" onClick={onRetry} className={smallBtnClass}>
          {copy.real.retryBtn}
        </button>
      </div>
    );
  }
  return null;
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
  const desktop = useDesktopWorkbench();

  useEffect(() => {
    let cancelled = false;
    setState('loading');
    getOwnBusiness(client, userId)
      .then((row) => {
        if (cancelled) return;
        setBusiness(row);
        if (row) onBusinessName(row.name);
        setState('ready');
      })
      .catch(() => {
        if (!cancelled) setState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [client, userId, reloadKey, onBusinessName]);

  const handleCreate = async () => {
    const name = nameInput.trim();
    const category = categoryInput.trim();
    if (!name || !category || creating) return;
    setCreating(true);
    setCreateError(false);
    try {
      const row = await createBusiness(client, { owner_id: userId, name, category });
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
        <SectionStatus state={state} copy={copy} onRetry={() => setReloadKey((k) => k + 1)} />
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
            {createError && (
              <p className="text-sm text-ink" role="alert">
                {copy.real.loadError}
              </p>
            )}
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
      userEmail={userEmail}
      plan={plan}
      view={view}
      onViewChange={setView}
      desktop={desktop}
      pilotConfirmed={pilotConfirmed}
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
  userEmail,
  plan,
  view,
  onViewChange,
  desktop,
  pilotConfirmed,
  onPilotConfirmed,
  onPilotReset,
  onConnectedCount,
  onLogout,
}: {
  copy: DashCopy;
  language: SiteLanguage;
  client: SupabaseClient;
  business: BusinessRow;
  userEmail: string;
  plan?: LoginPlan | null;
  view: DashboardView;
  onViewChange: (view: DashboardView) => void;
  desktop: boolean;
  pilotConfirmed: boolean;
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

  const loadConnections = useCallback(async () => {
    setConnState('loading');
    try {
      const rows = await listConnections(client, business.id);
      const next = connectionsToCardStates(rows);
      setCards(next);
      onConnectedCount(countConnectedCards(next));
      const telegramLabel = next.telegram.externalLabel;
      if (telegramLabel) setTelegramHandle(telegramLabel);
      setConnState('ready');
    } catch {
      setConnState('error');
    }
  }, [client, business.id, onConnectedCount]);

  useEffect(() => {
    void loadConnections();
  }, [loadConnections]);

  const connectedCount = cards ? countConnectedCards(cards) : 0;

  useEffect(() => {
    if (connectedCount < 3) onPilotReset();
  }, [connectedCount, onPilotReset]);

  const handleDisconnect = async (type: ConnectionType) => {
    if (connBusy) return;
    setConnBusy(type);
    setConnActionError(false);
    try {
      await disconnectConnection(client, business.id, type);
      await loadConnections();
    } catch {
      setConnActionError(true);
    } finally {
      setConnBusy(null);
    }
  };

  const handleTelegramConnect = async () => {
    const handle = telegramHandle.trim();
    if (!handle || connBusy) return;
    setConnBusy('telegram');
    setConnActionError(false);
    try {
      await upsertConnection(client, {
        business_id: business.id,
        type: 'telegram',
        status: 'connected',
        external_id: handle,
        external_label: handle,
      });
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
      onConfirm={onPilotConfirmed}
      userEmail={userEmail}
      plan={plan}
    />
  );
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
    />
  );

  const bookingsView = (
    <div className="space-y-10">
      <BookingsRegister copy={copy} language={language} client={client} businessId={business.id} />
      <PipelineSection copy={copy} client={client} />
    </div>
  );

  const center = desktop ? (
    view === 'connections' ? (
      connectionsView
    ) : view === 'sheet' ? (
      sheetEditor
    ) : (
      bookingsView
    )
  ) : view === 'connections' ? (
    connectionsView
  ) : view === 'sheet' ? (
    <div className="space-y-6">
      {sheetEditor}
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
            businessName={business.name}
            businessCategory={business.category}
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
            {view !== 'sheet' && sheetEditor}
            {confirmPanel}
          </aside>
        )}
      </div>
      <TabBar copy={copy} view={view} onViewChange={onViewChange} />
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
}) {
  const badge = (card: ConnectionCardState | undefined) => {
    if (!card) return null;
    if (card.status === 'error') {
      return <span className="text-xs font-semibold text-ink">· {copy.real.errorBadge}</span>;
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
            <button type="button" disabled className={ghostBtnClass}>
              {connectLabel}
            </button>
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
        <SectionStatus state={state} copy={copy} onRetry={onRetry} />
      </div>
      {actionError && (
        <p className="mt-2 text-sm text-ink" role="alert">
          {copy.real.loadError}
        </p>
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
              {telegramCard?.isConnected || telegramCard?.status === 'error' ? (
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
          </div>
        </div>
      )}
    </section>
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
  const fields: Array<{ key: keyof ItemDraft; label: string }> = [
    { key: 'name', label: copy.real.priceSheet.nameLabel },
    { key: 'price', label: copy.real.priceSheet.priceLabel },
    { key: 'unit', label: copy.real.priceSheet.unitLabel },
    { key: 'group_label', label: copy.real.priceSheet.groupLabel },
    { key: 'description', label: copy.real.priceSheet.descriptionLabel },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {fields.map(({ key, label }) => (
        <div key={key}>
          <label htmlFor={`${idPrefix}-${key}`} className={labelClass}>
            {label}
          </label>
          <input
            id={`${idPrefix}-${key}`}
            type="text"
            inputMode={key === 'price' ? 'decimal' : undefined}
            value={draft[key]}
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

  const load = useCallback(async () => {
    setState('loading');
    try {
      setItems(await listAllPriceItems(client, businessId));
      setState('ready');
    } catch {
      setState('error');
    }
  }, [client, businessId]);

  useEffect(() => {
    void load();
  }, [load]);

  const runAction = async (action: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setActionError(false);
    try {
      await action();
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

  const sheetCopy = copy.real.priceSheet;

  return (
    <section aria-label={sheetCopy.heading} className={panelClass}>
      <h2 className="text-lg font-semibold text-ink">{sheetCopy.heading}</h2>
      <SectionStatus state={state} copy={copy} onRetry={() => void load()} />
      {actionError && (
        <p className="mt-2 text-sm text-ink" role="alert">
          {copy.real.loadError}
        </p>
      )}
      {state === 'ready' && (
        <div className="mt-2">
          {items.length === 0 && <p className="py-3 text-sm text-muted">{sheetCopy.empty}</p>}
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
                        className={`text-sm font-semibold ${item.is_active ? 'text-ink' : 'text-muted'}`}
                      >
                        {item.name}
                      </p>
                      {(item.group_label || item.unit || item.description) && (
                        <p className="mt-0.5 text-xs text-muted">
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
                  <p className="mt-1.5 text-xs text-muted">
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
}: {
  copy: DashCopy;
  language: SiteLanguage;
  client: SupabaseClient;
  businessId: string;
}) {
  const [filter, setFilter] = useState<BookingStatus | 'all'>('all');
  const [state, setState] = useState<LoadState>('loading');
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState(false);

  // All rows load unfiltered so the per-status counts in the filter
  // chips are true totals; the chips then filter the loaded rows.
  const load = useCallback(async () => {
    setState('loading');
    try {
      setBookings(await listBookings(client, businessId));
      setState('ready');
    } catch {
      setState('error');
    }
  }, [client, businessId]);

  useEffect(() => {
    void load();
  }, [load]);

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
      const updated = await updateBookingStatus(client, booking.id, status);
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
        {delivered ? bookingsCopy.delivered : bookingsCopy.pending}
      </span>
    </span>
  );

  const visibleBookings =
    filter === 'all' ? bookings : bookings.filter((booking) => booking.status === filter);
  const days = buildRegisterDays(visibleBookings);

  return (
    <section aria-label={bookingsCopy.heading}>
      <h2 className="text-xl font-semibold text-ink">{bookingsCopy.heading}</h2>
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
        <SectionStatus state={state} copy={copy} onRetry={() => void load()} />
      </div>
      {actionError && (
        <p className="mt-2 text-sm text-ink" role="alert">
          {copy.real.loadError}
        </p>
      )}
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
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                          {receiptLine(bookingsCopy.calendarLabel, receipts.calendar)}
                          {receiptLine(bookingsCopy.sheetLabel, receipts.sheet)}
                          {receiptLine(bookingsCopy.telegramLabel, receipts.telegram)}
                          {(booking.status === 'no_show' || booking.reminder_sent_at) && (
                            <span className="inline-flex items-center gap-1.5">
                              <strong className="text-ink">{bookingsCopy.reminderLabel}</strong>
                              <span className={booking.reminder_sent_at ? 'text-accent' : 'text-muted'}>
                                {booking.reminder_sent_at
                                  ? `${bookingsCopy.delivered} · ${formatScheduledFor(booking.reminder_sent_at)}`
                                  : bookingsCopy.pending}
                              </span>
                            </span>
                          )}
                        </div>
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

  const pipe = copy.real.pipeline;

  const load = useCallback(async () => {
    setState('loading');
    try {
      const [leadRows, orderRows] = await Promise.all([listLeads(client), listOrders(client)]);
      setLeads(leadRows);
      setOrders(orderRows);
      setState('ready');
    } catch {
      setState('error');
    }
  }, [client]);

  useEffect(() => {
    void load();
  }, [load]);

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
      const updated = await updateLeadStatus(client, lead.id, status);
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
      const updated = await updateOrderStatus(client, order.id, status);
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
      <SectionStatus state={state} copy={copy} onRetry={() => void load()} />
      {actionError && (
        <p className="mt-2 text-sm text-ink" role="alert">
          {copy.real.loadError}
        </p>
      )}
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
                </div>
                {statusSelect(order.id, order.status, (status) =>
                  void handleOrderStatus(order, status),
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

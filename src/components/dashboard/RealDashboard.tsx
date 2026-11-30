import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { Bell, Calendar, MessageSquare } from 'lucide-react';
import type { SiteCopy } from '../../i18n/copy';
import {
  createBusiness,
  createPriceItem,
  disconnectConnection,
  getOwnBusiness,
  listAllPriceItems,
  listBookings,
  listConnections,
  setPriceItemActive,
  updatePriceItem,
  updatePriceItemSortOrder,
  upsertConnection,
  type BookingRow,
  type BookingStatus,
  type BusinessRow,
  type ConnectionType,
  type PriceSheetItemRow,
} from '../../lib/data';
import {
  bookingReceiptStates,
  buildBotQuoteLine,
  connectionsToCardStates,
  countConnectedCards,
  formatScheduledFor,
  parsePriceInput,
  swapSortOrders,
  type ConnectionCardState,
} from '../../lib/dashboardModel';
import { formatPhpPrice } from '../../utils/demoBot';

type DashCopy = SiteCopy['dashboard'];
type LoadState = 'loading' | 'ready' | 'error';

const inputClass =
  'mt-1.5 min-h-[44px] w-full rounded-xl border border-line bg-canvas px-3 py-2 text-sm text-ink focus:border-accent focus:outline-none transition-colors duration-state ease-press';
const labelClass = 'block text-xs font-medium text-muted';
const primaryBtnClass =
  'min-h-[44px] min-w-[44px] rounded-full bg-accent px-5 py-2.5 text-xs font-semibold text-accent-ink hover:bg-accent-hover active:translate-y-[1px] active:scale-[0.98] transition-[background-color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:opacity-60 disabled:cursor-not-allowed';
const ghostBtnClass =
  'min-h-[44px] min-w-[44px] rounded-full border border-line bg-surface px-5 py-2.5 text-xs font-semibold text-ink hover:border-accent/60 hover:bg-canvas active:translate-y-[1px] active:scale-[0.98] transition-[border-color,background-color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:opacity-60 disabled:cursor-not-allowed';
const smallBtnClass =
  'min-h-[36px] rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:border-accent/60 active:scale-[0.98] transition-[border-color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed';
const cardClass =
  'rounded-3xl border border-line bg-card p-6 sm:p-8 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.65)]';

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

interface RealDashboardProps {
  copy: DashCopy;
  client: SupabaseClient;
  userId: string;
  userEmail: string;
  onBusinessName: (name: string) => void;
  onConnectedCount: (count: number) => void;
}

export function RealDashboard({
  copy,
  client,
  userId,
  userEmail,
  onBusinessName,
  onConnectedCount,
}: RealDashboardProps) {
  const [business, setBusiness] = useState<BusinessRow | null>(null);
  const [state, setState] = useState<LoadState>('loading');
  const [reloadKey, setReloadKey] = useState(0);
  const [nameInput, setNameInput] = useState('');
  const [categoryInput, setCategoryInput] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState(false);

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

  return (
    <div className="space-y-6">
      <article className={cardClass}>
        <h2 className="text-lg font-semibold text-ink">{copy.real.businessHeading}</h2>
        <SectionStatus state={state} copy={copy} onRetry={() => setReloadKey((k) => k + 1)} />
        {state === 'ready' && business && (
          <p className="mt-2 text-sm text-muted">
            {business.name} · {business.category}
          </p>
        )}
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
      </article>

      {business && (
        <>
          <RealConnections
            copy={copy}
            client={client}
            businessId={business.id}
            userEmail={userEmail}
            onConnectedCount={onConnectedCount}
          />
          <PriceSheetEditor copy={copy} client={client} businessId={business.id} />
          <BookingsView copy={copy} client={client} businessId={business.id} />
        </>
      )}
    </div>
  );
}

function RealConnections({
  copy,
  client,
  businessId,
  userEmail,
  onConnectedCount,
}: {
  copy: DashCopy;
  client: SupabaseClient;
  businessId: string;
  userEmail: string;
  onConnectedCount: (count: number) => void;
}) {
  const [state, setState] = useState<LoadState>('loading');
  const [cards, setCards] = useState<Record<ConnectionType, ConnectionCardState> | null>(null);
  const [telegramHandle, setTelegramHandle] = useState('');
  const [busy, setBusy] = useState<ConnectionType | null>(null);
  const [actionError, setActionError] = useState(false);

  const load = useCallback(async () => {
    setState('loading');
    try {
      const rows = await listConnections(client, businessId);
      const next = connectionsToCardStates(rows);
      setCards(next);
      onConnectedCount(countConnectedCards(next));
      const telegramLabel = next.telegram.externalLabel;
      if (telegramLabel) setTelegramHandle(telegramLabel);
      setState('ready');
    } catch {
      setState('error');
    }
  }, [client, businessId, onConnectedCount]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDisconnect = async (type: ConnectionType) => {
    if (busy) return;
    setBusy(type);
    setActionError(false);
    try {
      await disconnectConnection(client, businessId, type);
      await load();
    } catch {
      setActionError(true);
    } finally {
      setBusy(null);
    }
  };

  const handleTelegramConnect = async () => {
    const handle = telegramHandle.trim();
    if (!handle || busy) return;
    setBusy('telegram');
    setActionError(false);
    try {
      await upsertConnection(client, {
        business_id: businessId,
        type: 'telegram',
        status: 'connected',
        external_id: handle,
        external_label: handle,
      });
      await load();
    } catch {
      setActionError(true);
    } finally {
      setBusy(null);
    }
  };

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

  const oauthCard = (
    type: 'facebook_page' | 'google_calendar',
    title: string,
    body: string,
    icon: React.ReactNode,
    fallbackLabel: string,
    disconnectLabel: string,
  ) => {
    const card = cards?.[type];
    return (
      <article className={cardClass}>
        <div className="flex items-start gap-3.5 min-w-0">
          <span
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-surface ${
              card?.isConnected ? 'border-accent/45 text-accent' : 'border-line text-muted'
            }`}
          >
            {icon}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-semibold text-ink">{title}</h3>
              {badge(card)}
            </div>
            <p className="mt-1 text-sm leading-relaxed text-muted">{body}</p>
          </div>
        </div>
        <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="flex-1 min-w-0 rounded-xl border border-line bg-canvas px-3 py-3 text-xs text-ink truncate">
            {card?.externalLabel ?? fallbackLabel}
          </p>
          {card?.isConnected || card?.status === 'error' ? (
            <button
              type="button"
              onClick={() => void handleDisconnect(type)}
              disabled={busy === type}
              className={ghostBtnClass}
            >
              {disconnectLabel}
            </button>
          ) : (
            <button type="button" disabled className={ghostBtnClass}>
              {type === 'facebook_page'
                ? copy.cards.facebook.connectBtn
                : copy.cards.google.connectBtn}
            </button>
          )}
        </div>
        {!card?.isConnected && card?.status !== 'error' && (
          <p className="mt-3 text-xs text-muted">{copy.real.oauthNote}</p>
        )}
      </article>
    );
  };

  const telegramCard = cards?.telegram;

  return (
    <div className="space-y-6">
      <SectionStatus state={state} copy={copy} onRetry={() => void load()} />
      {actionError && (
        <p className="text-sm text-ink" role="alert">
          {copy.real.loadError}
        </p>
      )}
      {state === 'ready' && (
        <>
          {oauthCard(
            'facebook_page',
            copy.cards.facebook.title,
            copy.cards.facebook.body,
            <MessageSquare className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />,
            copy.cards.facebook.inputLabel,
            copy.cards.facebook.disconnectBtn,
          )}
          {oauthCard(
            'google_calendar',
            copy.cards.google.title,
            copy.cards.google.body,
            <Calendar className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />,
            userEmail,
            copy.cards.google.disconnectBtn,
          )}
          <article className={cardClass}>
            <div className="flex items-start gap-3.5 min-w-0">
              <span
                className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border bg-surface ${
                  telegramCard?.isConnected ? 'border-accent/45 text-accent' : 'border-line text-muted'
                }`}
              >
                <Bell className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-semibold text-ink">{copy.cards.telegram.title}</h3>
                  {badge(telegramCard)}
                </div>
                <p className="mt-1 text-sm leading-relaxed text-muted">
                  {copy.cards.telegram.body}
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="flex-1 min-w-0">
                <label htmlFor="real-tg-handle" className={labelClass}>
                  {copy.cards.telegram.inputLabel}
                </label>
                <input
                  id="real-tg-handle"
                  type="text"
                  value={telegramHandle}
                  onChange={(e) => setTelegramHandle(e.target.value)}
                  className={inputClass}
                />
              </div>
              {telegramCard?.isConnected || telegramCard?.status === 'error' ? (
                <button
                  type="button"
                  onClick={() => void handleDisconnect('telegram')}
                  disabled={busy === 'telegram'}
                  className={ghostBtnClass}
                >
                  {copy.cards.telegram.disconnectBtn}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleTelegramConnect()}
                  disabled={busy === 'telegram' || !telegramHandle.trim()}
                  className={primaryBtnClass}
                >
                  {copy.cards.telegram.connectBtn}
                </button>
              )}
            </div>
          </article>
        </>
      )}
    </div>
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
            className={inputClass}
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
    <article className={cardClass}>
      <h2 className="text-lg font-semibold text-ink">{sheetCopy.heading}</h2>
      <SectionStatus state={state} copy={copy} onRetry={() => void load()} />
      {actionError && (
        <p className="mt-2 text-sm text-ink" role="alert">
          {copy.real.loadError}
        </p>
      )}
      {state === 'ready' && (
        <div className="mt-4 space-y-4">
          {items.length === 0 && <p className="text-sm text-muted">{sheetCopy.empty}</p>}
          {items.map((item, index) => (
            <div key={item.id} className="rounded-2xl border border-line bg-surface p-4 space-y-3">
              {editingId === item.id ? (
                <>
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
                </>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-ink">
                      {item.name}{' '}
                      <span className="font-mono font-medium tabular-nums">
                        {formatPhpPrice(item.price)}
                      </span>
                    </p>
                    <span
                      className={`text-xs font-semibold ${item.is_active ? 'text-accent' : 'text-muted'}`}
                    >
                      {item.is_active ? sheetCopy.activeBadge : sheetCopy.inactiveBadge}
                    </span>
                  </div>
                  {(item.group_label || item.unit || item.description) && (
                    <p className="text-xs text-muted">
                      {[item.group_label, item.unit, item.description].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  <p className="text-xs text-muted">
                    {sheetCopy.botSaysPrefix} {buildBotQuoteLine(item)}
                  </p>
                  <div className="flex flex-wrap gap-2">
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
                </>
              )}
            </div>
          ))}

          <div className="rounded-2xl border border-line bg-surface p-4 space-y-3">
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
    </article>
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

function BookingsView({
  copy,
  client,
  businessId,
}: {
  copy: DashCopy;
  client: SupabaseClient;
  businessId: string;
}) {
  const [filter, setFilter] = useState<BookingStatus | 'all'>('all');
  const [state, setState] = useState<LoadState>('loading');
  const [bookings, setBookings] = useState<BookingRow[]>([]);

  const load = useCallback(async () => {
    setState('loading');
    try {
      setBookings(await listBookings(client, businessId, filter === 'all' ? undefined : filter));
      setState('ready');
    } catch {
      setState('error');
    }
  }, [client, businessId, filter]);

  useEffect(() => {
    void load();
  }, [load]);

  const bookingsCopy = copy.real.bookings;
  const filterLabel = (value: BookingStatus | 'all'): string => {
    switch (value) {
      case 'all':
        return bookingsCopy.filterAll;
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

  const receiptLine = (label: string, delivered: boolean) => (
    <span className="inline-flex items-center gap-1.5">
      <strong className="text-ink">{label}</strong>
      <span className={delivered ? 'text-accent' : 'text-muted'}>
        {delivered ? bookingsCopy.delivered : bookingsCopy.pending}
      </span>
    </span>
  );

  return (
    <article className={cardClass}>
      <h2 className="text-lg font-semibold text-ink">{bookingsCopy.heading}</h2>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label={bookingsCopy.heading}>
        {BOOKING_FILTERS.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setFilter(value)}
            aria-pressed={filter === value}
            className={`min-h-[36px] rounded-full px-4 py-1.5 text-xs font-semibold active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              filter === value
                ? 'border border-accent/65 bg-surface text-accent'
                : 'border border-line bg-canvas text-muted hover:text-ink'
            }`}
          >
            {filterLabel(value)}
          </button>
        ))}
      </div>
      <div className="mt-4">
        <SectionStatus state={state} copy={copy} onRetry={() => void load()} />
      </div>
      {state === 'ready' && (
        <div className="mt-2 space-y-3">
          {bookings.length === 0 && <p className="text-sm text-muted">{bookingsCopy.empty}</p>}
          {bookings.map((booking) => {
            const receipts = bookingReceiptStates(booking);
            return (
              <div key={booking.id} className="rounded-2xl border border-line bg-surface p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-ink">{booking.service_name}</p>
                  <span className="text-xs font-semibold text-accent">
                    {filterLabel(booking.status)}
                  </span>
                </div>
                <p className="text-xs text-muted">
                  {[booking.customer_name, booking.customer_mobile].filter(Boolean).join(' · ')}
                </p>
                <p className="text-xs text-muted">
                  {formatScheduledFor(booking.scheduled_for) ?? bookingsCopy.notScheduled}
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                  {receiptLine(bookingsCopy.calendarLabel, receipts.calendar)}
                  {receiptLine(bookingsCopy.sheetLabel, receipts.sheet)}
                  {receiptLine(bookingsCopy.telegramLabel, receipts.telegram)}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}

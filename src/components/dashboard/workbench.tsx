import { Fragment, useEffect, useState } from 'react';
import { Bot, CalendarCheck, Cable, CheckCircle2, KeyRound, LogOut, ReceiptText, Sparkles } from 'lucide-react';
import type { LoginPlan, SiteCopy } from '../../i18n/copy';
import type { BookingStatus } from '../../lib/data';

/*
  GT-254: shared workbench pieces for the dashboard. One desk, one
  register: the wire carries connection status, the stamp carries a
  booking's state, and actions follow record grammar (squared and
  bordered) instead of the retired card-and-pill pattern. Used by the
  data-backed dashboard and by the demo dashboard so both modes share
  one composition.
*/

export type DashCopy = SiteCopy['dashboard'];
export type DashboardView = 'bookings' | 'sheet' | 'connections' | 'testbot' | 'agentAccess';

/* The one breakpoint: at 1280 CSS px and above the dashboard is the
   three-zone desk; below it, the three-tab pattern. */
export function useDesktopWorkbench(): boolean {
  const [matches, setMatches] = useState<boolean>(
    () =>
      typeof window !== 'undefined' && window.matchMedia('(min-width: 1280px)').matches,
  );
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1280px)');
    const onChange = () => setMatches(query.matches);
    onChange();
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return matches;
}

export const recordBtnClass =
  'min-h-[44px] rounded-md border border-line bg-card px-4 py-2 text-xs font-semibold text-ink hover:border-accent/60 active:scale-[0.98] transition-[border-color,background-color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed';
export const recordPrimaryBtnClass =
  'min-h-[44px] rounded-md border border-accent bg-accent px-4 py-2 text-xs font-semibold text-accent-ink hover:bg-accent-hover active:scale-[0.98] transition-[background-color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed';

export interface WireConnection {
  name: string;
  connected: boolean;
}

function WireNodes({
  connections,
  onSelect,
}: {
  connections: WireConnection[];
  onSelect?: () => void;
}) {
  return (
    <div className="flex flex-1 items-center" aria-hidden={onSelect ? undefined : true}>
      {connections.map((connection, index) => {
        const nodeContent = (
          <>
            <span
              className={`h-3 w-3 shrink-0 rounded-full border-2 ${
                connection.connected
                  ? 'border-brand-blue bg-brand-blue'
                  : 'border-muted bg-transparent'
              }`}
            />
            <span
              className={`hidden text-xs font-semibold min-[420px]:inline ${
                connection.connected ? 'text-ink' : 'text-muted'
              }`}
            >
              {connection.name}
            </span>
          </>
        );
        return (
          <Fragment key={connection.name}>
            {/* GT-284: with no onSelect (the WireStrip usage) the node
                renders as a span, so a disabled button never nests
                inside the strip's own button; with onSelect it stays a
                button and now carries a 44px minimum width, since the
                label hides under 420px and the target collapsed to the
                width of the dot. */}
            {onSelect ? (
              <button
                type="button"
                onClick={onSelect}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 pr-1 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
              >
                {nodeContent}
              </button>
            ) : (
              <span className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 pr-1">
                {nodeContent}
              </span>
            )}
            {index < connections.length - 1 && (
              <span
                className={`mx-1 h-[2px] min-w-3 flex-1 ${
                  connection.connected && connections[index + 1].connected
                    ? 'bg-brand-blue'
                    : 'bg-line'
                }`}
              />
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

export function WireCounter({ copy, count }: { copy: DashCopy; count: number }) {
  return (
    <p className="shrink-0 font-mono text-xs font-semibold tabular-nums tracking-wide text-ink">
      {count} {copy.real.wireCounterSuffix}
    </p>
  );
}

/* Desktop: the wire band across the top of the center column. */
export function WireBand({
  copy,
  connections,
  count,
  onSelectConnections,
}: {
  copy: DashCopy;
  connections: WireConnection[];
  count: number;
  onSelectConnections: () => void;
}) {
  return (
    <div className="flex items-center gap-3 border border-line bg-card px-3 py-1.5">
      <WireNodes connections={connections} onSelect={onSelectConnections} />
      <WireCounter copy={copy} count={count} />
    </div>
  );
}

/* Phone, Bookings tab: the wire compressed to a one-line strip. */
export function WireStrip({
  copy,
  connections,
  count,
  onSelectConnections,
}: {
  copy: DashCopy;
  connections: WireConnection[];
  count: number;
  onSelectConnections: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelectConnections}
      className="flex min-h-[48px] w-full items-center gap-3 border border-line bg-card px-3 py-1.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
    >
      <WireNodes connections={connections} />
      <WireCounter copy={copy} count={count} />
    </button>
  );
}

/*
  GT-292 Phase A: static skeleton placeholders for the dashboard
  sections. Each skeleton mirrors the real layout of its section so
  the page does not jump when data lands. Blocks use only the existing
  Still Space surface tokens (border-line, bg-canvas, bg-card); there
  is no animation and no new color.
*/

export function SkeletonBlock({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`border border-line bg-canvas ${className}`} />;
}

/* Business profile: the two form rows of the create / profile form. */
export function ProfileSkeleton() {
  return (
    <div className="mt-4 space-y-4" role="status" aria-label="Loading">
      <div className="grid gap-3 sm:grid-cols-2">
        <SkeletonBlock className="h-[68px]" />
        <SkeletonBlock className="h-[68px]" />
      </div>
      <SkeletonBlock className="h-[46px] w-40" />
    </div>
  );
}

/* Connections: the three wire rows (icon tile, label lines, action). */
export function ConnectionsSkeleton() {
  return (
    <div className="mt-6 space-y-9" role="status" aria-label="Loading">
      {[0, 1, 2].map((row) => (
        <div key={row} className="pl-8">
          <div className="flex items-start gap-3.5">
            <SkeletonBlock className="h-10 w-10 shrink-0" />
            <div className="min-w-0 flex-1 space-y-2">
              <SkeletonBlock className="h-4 w-40" />
              <SkeletonBlock className="h-3 w-full max-w-md" />
            </div>
          </div>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <SkeletonBlock className="h-[46px] min-w-0 flex-1" />
            <SkeletonBlock className="h-[46px] w-32 shrink-0" />
          </div>
        </div>
      ))}
    </div>
  );
}

/* Price sheet: table-like item rows inside the sheet panel. */
export function PriceSheetSkeleton() {
  return (
    <div className="mt-2" role="status" aria-label="Loading">
      {[0, 1, 2].map((row) => (
        <div key={row} className="border-t border-line py-4 first:border-t-0 first:pt-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <SkeletonBlock className="h-4 w-48" />
              <SkeletonBlock className="h-3 w-64 max-w-full" />
            </div>
            <SkeletonBlock className="h-[44px] w-24 shrink-0" />
          </div>
          <SkeletonBlock className="mt-2.5 h-3 w-56 max-w-full" />
        </div>
      ))}
    </div>
  );
}

/* Bookings register and sales pipeline: register rows. */
export function RegisterSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="mt-2 border border-line bg-card" role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, row) => (
        <div
          key={row}
          className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-3 border-t border-line first:border-t-0 sm:grid-cols-[92px_minmax(0,1fr)_minmax(0,1fr)_auto]"
        >
          <SkeletonBlock className="hidden h-3 w-16 sm:block" />
          <SkeletonBlock className="h-4 w-40 max-w-full" />
          <SkeletonBlock className="hidden h-3 w-32 sm:block" />
          <SkeletonBlock className="h-5 w-20" />
        </div>
      ))}
    </div>
  );
}

/* Pipeline rows sit inside a panel rather than a register frame. */
export function PipelineSkeleton() {
  return (
    <div className="mt-2" role="status" aria-label="Loading">
      {[0, 1, 2].map((row) => (
        <div key={row} className="border-t border-line py-4 first:border-t-0">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 flex-1 space-y-2">
              <SkeletonBlock className="h-4 w-44 max-w-full" />
              <SkeletonBlock className="h-3 w-64 max-w-full" />
              <SkeletonBlock className="h-3 w-40 max-w-full" />
            </div>
            <SkeletonBlock className="h-[68px] w-full shrink-0 sm:w-52" />
          </div>
        </div>
      ))}
    </div>
  );
}

/*
  GT-292 Phase A: the one calm inline banner for load and mutation
  failures across every dashboard section. Keeps role="alert" on the
  message and an optional Retry action.
*/
export function InlineErrorBanner({
  message,
  retryLabel,
  onRetry,
}: {
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="mt-3 flex flex-wrap items-center gap-3 border border-line bg-canvas px-3 py-2.5">
      <p className="text-sm text-ink" role="alert">
        {message}
      </p>
      {onRetry && retryLabel && (
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[44px] rounded-md border border-line bg-card px-3 py-2 text-xs font-semibold text-ink hover:border-accent/60 active:scale-[0.98] transition-[border-color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {retryLabel}
        </button>
      )}
    </div>
  );
}

export function ConfirmPilotPanel({
  copy,
  connectedCount,
  missingName,
  confirmed,
  onConfirm,
  userEmail,
  plan,
  forceReady,
  busy,
  readyNoteText,
  errorNote,
  setupDeskUrl,
  pendingConfirmation,
}: {
  copy: DashCopy;
  connectedCount: number;
  missingName: string | null;
  confirmed: boolean;
  onConfirm: () => void;
  userEmail: string;
  /* GT-289 (L6): the setup the owner picked on a pricing card,
     restored across the Google redirect. Null keeps the pilot
     presentation exactly as before. A regular pick swaps the badge
     and confirm label to the regular setup copy and drops the
     pilot deposit note, which does not apply to it. */
  plan?: LoginPlan | null;
  /* GT-303: real-mode only extensions. All optional; when absent
     (the demo workbench) the panel renders exactly as before. */
  forceReady?: boolean;
  busy?: boolean;
  readyNoteText?: string;
  errorNote?: string | null;
  setupDeskUrl?: string | null;
  /* GT-308: real-mode only. The confirmation was saved on the
     business profile but /api/pilot did not record it, so the
     panel shows setup in progress with confirmation pending
     instead of the confirmed banner. */
  pendingConfirmation?: boolean;
}) {
  const ready = forceReady ?? (connectedCount >= 3);
  const isRegular = plan === 'regular';
  const badge = isRegular ? copy.regularBadge : copy.pilotBadge;
  const confirmLabel = isRegular ? copy.regularConfirmBtn : copy.confirmBtn;
  if (confirmed) {
    return (
      <section
        aria-label={badge}
        className="border border-accent/40 bg-surface p-5"
        data-testid="pilot-confirmed-banner"
      >
        <div className="flex items-center gap-2 font-semibold text-accent">
          <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {copy.confirmedTitle}
        </div>
        <p className="mt-2 text-xs leading-relaxed text-muted">
          {copy.confirmedBodyPrefix} {userEmail} {copy.confirmedBodySuffix}
        </p>
        {setupDeskUrl && (
          <div className="mt-4">
            <h3 className="text-sm font-semibold text-ink">{copy.setupInProgressTitle}</h3>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {copy.setupInProgressBody}
            </p>
            <a
              href={setupDeskUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex min-h-[44px] items-center text-sm font-semibold text-accent underline decoration-accent/40 underline-offset-2 hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
            >
              {copy.setupDeskLinkLabel}
            </a>
          </div>
        )}
      </section>
    );
  }
  if (pendingConfirmation) {
    /*
      GT-308: setup in progress, confirmation pending. Same desk
      link as the confirmed banner (the web desk is live either
      way), but no confirmed title and no recorded-request copy:
      /api/pilot has not recorded this confirmation yet.
    */
    return (
      <section
        aria-label={badge}
        className="border border-line bg-surface p-5"
        data-testid="pilot-confirm-pending"
      >
        <h3 className="text-sm font-semibold text-ink">{copy.setupInProgressTitle}</h3>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          {copy.confirmPendingBody}
        </p>
        {setupDeskUrl && (
          <a
            href={setupDeskUrl}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex min-h-[44px] items-center text-sm font-semibold text-accent underline decoration-accent/40 underline-offset-2 hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
          >
            {copy.setupDeskLinkLabel}
          </a>
        )}
      </section>
    );
  }
  return (
    <section
      aria-label={badge}
      className={
        ready ? 'border border-line bg-surface p-5' : 'border border-dashed border-line bg-card p-5'
      }
    >
      <p className="font-mono text-xs font-semibold tabular-nums text-accent">{badge}</p>
      {!isRegular && (
        <p className={`mt-2 text-sm tabular-nums ${ready ? 'text-ink' : 'text-muted'}`}>
          {copy.depositNote}
        </p>
      )}
      <button
        type="button"
        disabled={!ready || busy}
        onClick={onConfirm}
        className={`mt-4 min-h-[48px] w-full rounded-md px-5 py-3 text-sm font-semibold transition-[background-color,color,transform] duration-state ease-press focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card ${
          ready
            ? 'bg-accent text-accent-ink hover:bg-accent-hover active:translate-y-[1px] active:scale-[0.98] cursor-pointer'
            : 'border border-line bg-canvas text-muted cursor-not-allowed'
        }`}
      >
        {confirmLabel}
      </button>
      <p className="mt-3 text-xs text-muted">
        {ready
          ? (readyNoteText ?? copy.readyNote)
          : missingName
            ? `${copy.real.confirmReasonPrefix}${missingName}${copy.real.confirmReasonSuffix}`
            : `${copy.incompletePrefix}${connectedCount}${copy.incompleteSuffix}`}
      </p>
      {errorNote && (
        <p className="mt-2 text-xs font-semibold text-ink" role="alert">
          {errorNote}
        </p>
      )}
    </section>
  );
}

export function StatusStamp({ status, label }: { status: BookingStatus; label: string }) {
  if (status === 'confirmed') {
    return (
      <span className="inline-flex -rotate-2 items-center gap-1 bg-brand-blue px-2 py-1 font-mono text-[11px] font-semibold uppercase tracking-wide text-white">
        <Sparkles className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
        {label}
      </span>
    );
  }
  if (status === 'no_show') {
    return (
      <span className="inline-flex rotate-1 items-center gap-1 border border-warning px-2 py-1 font-mono text-[11px] font-semibold uppercase tracking-wide text-warning outline outline-1 outline-warning outline-offset-2">
        <span aria-hidden="true">×</span>
        {label}
      </span>
    );
  }
  return (
    <span className="font-mono text-[11px] font-semibold uppercase tracking-wide text-muted">
      {label}
    </span>
  );
}

/* GT-296: the testbot item is real-mode only. DemoWorkbench has no
   business id, no Supabase client, and no /api/desk caller, so it has
   no sandbox to point the tab at; RailNav and TabBar exclude the item
   unless showTestBot is passed, which only RealDashboard does.
   GT-331: the agentAccess item is gated the same way, behind
   showAgentAccess: the AI Agent Access section administers real API
   keys for a real business, which demo mode does not have. */
const NAV_ITEMS: Array<{
  view: DashboardView;
  label: (copy: DashCopy) => string;
  Icon: typeof CalendarCheck;
}> = [
  { view: 'bookings', label: (copy) => copy.real.nav.bookings, Icon: CalendarCheck },
  { view: 'sheet', label: (copy) => copy.real.nav.priceSheet, Icon: ReceiptText },
  { view: 'testbot', label: (copy) => copy.real.sandbox.title, Icon: Bot },
  { view: 'connections', label: (copy) => copy.real.nav.connections, Icon: Cable },
  { view: 'agentAccess', label: (copy) => copy.real.nav.agentAccess, Icon: KeyRound },
];

function visibleNavItems(showTestBot: boolean, showAgentAccess: boolean) {
  return NAV_ITEMS.filter(
    (item) =>
      (item.view !== 'testbot' || showTestBot) &&
      (item.view !== 'agentAccess' || showAgentAccess),
  );
}

export function RailNav({
  copy,
  view,
  onViewChange,
  businessName,
  businessCategory,
  userEmail,
  onLogout,
  showTestBot = false,
  showAgentAccess = false,
}: {
  copy: DashCopy;
  view: DashboardView;
  onViewChange: (view: DashboardView) => void;
  businessName: string;
  businessCategory?: string | null;
  userEmail: string;
  onLogout: () => void;
  /* GT-296: real-mode only; see the NAV_ITEMS note above. */
  showTestBot?: boolean;
  /* GT-331: real-mode only; see the NAV_ITEMS note above. */
  showAgentAccess?: boolean;
}) {
  const navItems = visibleNavItems(showTestBot, showAgentAccess);
  return (
    <aside className="sticky top-6 hidden max-h-[calc(100vh-3rem)] w-[232px] shrink-0 flex-col self-start min-[1280px]:flex">
      <div className="flex items-center gap-2.5">
        <img
          src="/brand/icon-192.png?v=614599a3"
          alt=""
          width={192}
          height={192}
          className="h-9 w-9 shrink-0 object-contain"
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{businessName}</p>
          {businessCategory && (
            <p className="truncate text-xs text-muted">{businessCategory}</p>
          )}
        </div>
      </div>
      <nav className="mt-8 space-y-1" aria-label={copy.heading}>
        {navItems.map(({ view: itemView, label, Icon }) => {
          const active = view === itemView;
          return (
            <button
              key={itemView}
              type="button"
              onClick={() => onViewChange(itemView)}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-[44px] w-full items-center gap-2.5 px-2 text-left text-sm font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm ${
                active ? 'text-accent' : 'text-muted hover:text-ink'
              }`}
            >
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                  active ? 'bg-accent' : 'border border-muted bg-transparent'
                }`}
              />
              <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              {label(copy)}
            </button>
          );
        })}
      </nav>
      {/* GT-275: the hairline above the rail's account block is
          removed (owner's decorative-line ban); the auto margin and
          padding keep the block grouped at the rail's foot. */}
      <div className="mt-auto pt-4">
        <p className="truncate text-xs text-muted">{userEmail}</p>
        <button
          type="button"
          onClick={onLogout}
          className="mt-1 inline-flex min-h-[44px] items-center gap-1.5 text-sm font-medium text-ink hover:text-accent active:scale-[0.98] transition-[color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
        >
          <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          {copy.logout}
        </button>
      </div>
    </aside>
  );
}

export function TabBar({
  copy,
  view,
  onViewChange,
  showTestBot = false,
  showAgentAccess = false,
}: {
  copy: DashCopy;
  view: DashboardView;
  onViewChange: (view: DashboardView) => void;
  /* GT-296: real-mode only; see the NAV_ITEMS note above. */
  showTestBot?: boolean;
  /* GT-331: real-mode only; see the NAV_ITEMS note above. */
  showAgentAccess?: boolean;
}) {
  const navItems = visibleNavItems(showTestBot, showAgentAccess);
  const gridClass =
    navItems.length >= 5
      ? 'grid grid-cols-5'
      : navItems.length === 4
        ? 'grid grid-cols-4'
        : 'grid grid-cols-3';
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-card min-[1280px]:hidden"
      aria-label={copy.heading}
    >
      <div className={gridClass}>
        {navItems.map(({ view: itemView, label, Icon }) => {
          const active = view === itemView;
          return (
            <button
              key={itemView}
              type="button"
              onClick={() => onViewChange(itemView)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex min-h-[52px] flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-semibold cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                active ? 'text-accent' : 'text-muted'
              }`}
            >
              {active && <span className="absolute inset-x-0 top-0 h-0.5 bg-accent" />}
              <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              {label(copy)}
            </button>
          );
        })}
      </div>
    </nav>
  );
}

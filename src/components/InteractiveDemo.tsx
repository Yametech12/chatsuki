import { useEffect, useRef, useState } from 'react';
import { Bell, Calendar, FileSpreadsheet, MessageSquare, Send, Tag } from 'lucide-react';
import type { SiteCopy, SiteLanguage } from '../i18n/copy';
import {
  DEFAULT_TASTING_PRICE,
  buildBookingStepConversation,
  formatPhpPrice,
  getPriceSheetWithCustomTasting,
  sanitizePriceInput,
  type BookingStage,
  type PriceSheetItem,
} from '../utils/demoBot';

interface InteractiveDemoProps {
  language: SiteLanguage;
  onLanguageChange: (language: SiteLanguage) => void;
  copy: SiteCopy['demo'];
  // GT-234 Phase C: when the signed in owner's real sheet is loaded, it
  // replaces the local sheet and the tasting price editor is hidden (the
  // sheet is managed in the dashboard). Absent or empty keeps the local
  // demo behavior exactly as before.
  priceSheetOverride?: PriceSheetItem[] | null;
}

const BOOKING_STAGES: Array<{ stage: Exclude<BookingStage, 'quote'>; index: number }> = [
  { stage: 'ask_mobile', index: 0 },
  { stage: 'ask_schedule', index: 1 },
  { stage: 'confirmed', index: 2 },
];

export function InteractiveDemo({
  language,
  onLanguageChange,
  copy,
  priceSheetOverride,
}: InteractiveDemoProps) {
  const [priceInput, setPriceInput] = useState<string>(String(DEFAULT_TASTING_PRICE));
  const [quotedPrice, setQuotedPrice] = useState<number>(DEFAULT_TASTING_PRICE);
  const [stage, setStage] = useState<BookingStage>('quote');
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  };

  useEffect(() => clearTimers, []);

  const parsedInput = sanitizePriceInput(priceInput);
  const effectivePrice = parsedInput > 0 ? parsedInput : DEFAULT_TASTING_PRICE;
  const overrideActive = Boolean(priceSheetOverride && priceSheetOverride.length > 0);
  const overridePrice = overrideActive
    ? (priceSheetOverride?.find((item) => item.id === 'tasting-set')?.price ??
      priceSheetOverride?.[0]?.price ??
      quotedPrice)
    : quotedPrice;
  const priceSheet = overrideActive
    ? (priceSheetOverride as PriceSheetItem[])
    : getPriceSheetWithCustomTasting(quotedPrice);
  const itemNames: Record<string, string> = {
    'tasting-set': copy.items.tasting,
    'lounge-table': copy.items.lounge,
    'pastry-pairing': copy.items.pastry,
  };

  const conversation = buildBookingStepConversation(overridePrice, language, stage);

  const handleAskAgain = () => {
    clearTimers();
    setQuotedPrice(effectivePrice);
    setStage('quote');
  };

  const handleSeeBooking = () => {
    clearTimers();
    setQuotedPrice(effectivePrice);
    setStage('ask_mobile');

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      setStage('confirmed');
      return;
    }

    const t1 = window.setTimeout(() => setStage('ask_schedule'), 850);
    const t2 = window.setTimeout(() => setStage('confirmed'), 1700);
    timersRef.current = [t1, t2];
  };

  const handleSelectBookingStep = (nextStage: Exclude<BookingStage, 'quote'>) => {
    clearTimers();
    setQuotedPrice(effectivePrice);
    setStage(nextStage);
  };

  const handleReset = () => {
    clearTimers();
    setPriceInput(String(DEFAULT_TASTING_PRICE));
    setQuotedPrice(DEFAULT_TASTING_PRICE);
    setStage('quote');
  };

  const handleLanguageSwitch = (nextLang: SiteLanguage) => {
    setQuotedPrice(effectivePrice);
    onLanguageChange(nextLang);
  };

  const stageStatusText =
    stage === 'quote'
      ? copy.collectingStatus
      : stage === 'ask_mobile'
        ? copy.needMobileStatus
        : stage === 'ask_schedule'
          ? copy.needScheduleStatus
          : copy.confirmedStatus;

  const activeStepIndex =
    stage === 'ask_mobile' ? 0 : stage === 'ask_schedule' ? 1 : stage === 'confirmed' ? 2 : -1;

  return (
    <section
      id="demo"
      className="py-20 sm:py-28 border-t border-line bg-surface"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl sm:text-4xl font-semibold text-ink">
            {copy.heading}
          </h2>
          <p className="mt-4 text-base leading-relaxed text-muted">{copy.subtitle}</p>
        </div>

        <div className="mt-12 sm:mt-16 grid gap-6 lg:gap-8 lg:grid-cols-12 items-start">
          {/* Left: Price Sheet + Controls */}
          <div className="card-lift lg:col-span-5 rounded-3xl border border-line bg-card p-6 sm:p-8 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.65)]">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-line">
              <div className="flex items-center gap-2.5">
                <Tag className="h-4 w-4 text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <h3 className="text-sm font-semibold text-ink">{copy.sheetTitle}</h3>
              </div>
              <span className="text-xs font-medium text-muted">{copy.sheetTag}</span>
            </div>

            <div className="mt-4 divide-y divide-line">
              {priceSheet.map((item) => (
                <div
                  key={item.id}
                  className="py-4 flex items-center justify-between gap-4 text-sm"
                >
                  <span className="text-ink">{itemNames[item.id] ?? item.name}</span>
                  <span className="font-mono font-medium tabular-nums text-ink shrink-0">
                    {formatPhpPrice(item.price)}
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-6 pt-6 border-t border-line">
              {!overrideActive && (
                <>
                  <label
                    htmlFor="sample-tasting-price"
                    className="block text-xs font-semibold tracking-wider text-muted"
                  >
                    {copy.priceLabel}
                  </label>
                  <div className="mt-2 flex min-h-[48px] items-center rounded-2xl border border-line bg-canvas px-4 py-2 focus-within:border-accent transition-colors duration-state ease-press">
                    <span className="font-mono text-base text-accent mr-2" aria-hidden="true">
                      ₱
                    </span>
                    <input
                      id="sample-tasting-price"
                      type="text"
                      inputMode="numeric"
                      value={priceInput}
                      onChange={(e) => setPriceInput(e.target.value)}
                      className="w-full bg-transparent font-mono text-base tabular-nums text-ink focus:outline-none"
                      aria-label={copy.priceAria}
                    />
                  </div>
                </>
              )}

              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleAskAgain}
                  className="min-h-[44px] min-w-[44px] rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink hover:bg-accent-hover active:translate-y-[1px] active:scale-[0.98] transition-[background-color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                >
                  {copy.askAgainBtn}
                </button>
                <button
                  type="button"
                  onClick={handleSeeBooking}
                  className="min-h-[44px] min-w-[44px] rounded-full border border-line bg-surface px-5 py-2.5 text-sm font-medium text-ink hover:border-accent/60 hover:bg-canvas active:translate-y-[1px] active:scale-[0.98] transition-[border-color,background-color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                >
                  {copy.seeBookingBtn}
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="min-h-[44px] min-w-[44px] rounded-full border border-line px-5 py-2.5 text-sm font-medium text-muted hover:border-accent/50 hover:text-ink active:translate-y-[1px] active:scale-[0.98] transition-[border-color,color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                >
                  {copy.resetBtn}
                </button>
              </div>
            </div>
          </div>

          {/* Right: Messenger Preview */}
          <div className="card-lift lg:col-span-7 rounded-3xl border border-line bg-card p-6 sm:p-8 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.65)]">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-line">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-muted">
                  <MessageSquare className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-base font-semibold text-ink">{copy.businessName}</p>
                  <p className="text-xs text-muted">{copy.previewSubtitle}</p>
                </div>
              </div>

              <div
                className="inline-flex items-center gap-1 rounded-full border border-line bg-canvas p-1"
                role="group"
                aria-label={copy.languageGroupAria}
              >
                <button
                  type="button"
                  onClick={() => handleLanguageSwitch('en')}
                  aria-pressed={language === 'en'}
                  className={`min-h-[44px] min-w-[44px] rounded-full px-4 py-2 text-xs font-semibold active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    language === 'en'
                      ? 'border border-accent/65 bg-card text-accent'
                      : 'border border-transparent text-muted hover:text-ink'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => handleLanguageSwitch('tl')}
                  aria-pressed={language === 'tl'}
                  className={`min-h-[44px] min-w-[44px] rounded-full px-4 py-2 text-xs font-semibold active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    language === 'tl'
                      ? 'border border-accent/65 bg-card text-accent'
                      : 'border border-transparent text-muted hover:text-ink'
                  }`}
                >
                  Tagalog
                </button>
              </div>
            </div>

            {/* Step progression indicator: strictly Name -> Mobile -> Schedule */}
            <div className="mt-4 rounded-2xl border border-line bg-canvas p-4">
              <div className="flex flex-wrap items-center gap-2">
                {BOOKING_STAGES.map(({ stage: stepStage, index }) => {
                  const reached = activeStepIndex >= index;
                  const isCurrent = stage === stepStage;
                  return (
                    <button
                      key={stepStage}
                      type="button"
                      onClick={() => handleSelectBookingStep(stepStage)}
                      aria-pressed={isCurrent}
                      className={`min-h-[44px] min-w-[44px] rounded-full px-4 py-2 text-xs font-semibold active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${isCurrent ? 'chip-pop' : ''} ${
                        isCurrent
                          ? 'border border-accent/80 bg-card text-accent'
                          : reached
                            ? 'border border-accent/35 bg-surface text-accent'
                            : 'border border-line bg-card text-muted hover:border-accent/45 hover:text-ink'
                      }`}
                    >
                      {copy.stepLabels[index]}
                    </button>
                  );
                })}
              </div>
              <p
                className={`mt-3 text-xs font-medium ${
                  conversation.confirmed ? 'text-accent' : 'text-muted'
                }`}
                data-testid="demo-booking-status"
              >
                {stageStatusText}
              </p>
            </div>

            <div className="mt-6 space-y-4" data-testid="demo-chat-messages">
              {conversation.messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`bubble-in flex flex-col ${
                    msg.sender === 'customer' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                      msg.sender === 'customer'
                        ? 'bg-surface text-ink'
                        : 'border border-line bg-canvas text-ink'
                    }`}
                  >
                    {msg.text}
                  </div>
                  <span className="mt-1.5 font-mono text-xs tabular-nums text-muted">
                    {msg.sender === 'customer' ? copy.customerLabel : copy.botLabel} ·{' '}
                    {msg.timestamp}
                  </span>
                </div>
              ))}
            </div>

            {conversation.confirmed && conversation.sync && (
              <div
                className="bubble-in mt-6 rounded-2xl border border-accent/35 bg-canvas p-4 sm:p-5 space-y-3"
                data-testid="demo-booking-sync"
              >
                <p className="text-xs font-semibold text-accent">{copy.syncHeading}</p>
                <div className="flex items-start gap-3 text-xs text-muted">
                  <FileSpreadsheet
                    className="h-4 w-4 text-muted shrink-0 mt-0.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="text-ink">{copy.sheetSyncLabel}</strong>{' '}
                    {conversation.sync.sheetRow}
                  </span>
                </div>
                <div className="flex items-start gap-3 text-xs text-muted">
                  <Calendar
                    className="h-4 w-4 text-muted shrink-0 mt-0.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="text-ink">{copy.calendarSyncLabel}</strong>{' '}
                    {conversation.sync.calendarEvent}
                  </span>
                </div>
                <div className="flex items-start gap-3 text-xs text-muted">
                  <Send
                    className="h-4 w-4 text-accent shrink-0 mt-0.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="text-ink">{copy.telegramSyncLabel}</strong>{' '}
                    {conversation.sync.telegramAlert}
                  </span>
                </div>
                <div
                  className="flex items-start gap-3 text-xs text-muted pt-3 border-t border-line"
                  data-testid="demo-reminder-card"
                >
                  <Bell
                    className="h-4 w-4 text-muted shrink-0 mt-0.5"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span>
                    <strong className="text-ink">{copy.reminderSyncLabel}</strong>{' '}
                    {conversation.sync.reminderCard}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="mx-auto mt-12 sm:mt-16 max-w-3xl text-center space-y-4 text-base leading-relaxed text-ink">
          <p>{copy.belowPrimary}</p>
          <p className="text-sm text-muted">{copy.belowSecondary}</p>
        </div>
      </div>
    </section>
  );
}

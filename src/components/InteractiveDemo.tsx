import { useEffect, useRef, useState } from 'react';
import { Bell, Calendar, FileSpreadsheet, MessageSquare, Send, Tag } from 'lucide-react';
import { SectionChip } from './BubbleMark';
import type { SiteCopy, SiteLanguage } from '../i18n/copy';
import {
  DEFAULT_TASTING_PRICE,
  buildBookingStepConversation,
  formatPhpPrice,
  getPriceSheetWithCustomTasting,
  parsePriceInput,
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

/*
  GT-238 presentation pass: the bot reply moment. While botTyping is on,
  the newest bot message is held back and a typing bubble renders in its
  place; when the timer ends the real bubble mounts and the gated
  bubble-in utility plays. Pure presentation: the conversation data, the
  step order, and the booking timers are exactly as before. Under
  prefers-reduced-motion the reply renders immediately, no timer runs.
*/
function DemoTypingBubble() {
  return (
    <div className="flex flex-col items-start" aria-hidden="true">
      <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-sm border border-line bg-canvas px-4 py-3 shadow-[0_10px_28px_-14px_rgba(82,32,129,0.16)]">
        <span className="typing-dot" />
        <span className="typing-dot" style={{ animationDelay: '150ms' }} />
        <span className="typing-dot" style={{ animationDelay: '300ms' }} />
      </div>
    </div>
  );
}

export function InteractiveDemo({
  language,
  onLanguageChange,
  copy,
  priceSheetOverride,
}: InteractiveDemoProps) {
  const [priceInput, setPriceInput] = useState<string>(String(DEFAULT_TASTING_PRICE));
  const [quotedPrice, setQuotedPrice] = useState<number>(DEFAULT_TASTING_PRICE);
  const [stage, setStage] = useState<BookingStage>('quote');
  const [botTyping, setBotTyping] = useState<boolean>(false);
  const [priceFlash, setPriceFlash] = useState<boolean>(false);
  const timersRef = useRef<number[]>([]);
  const typingTimerRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const firstRenderRef = useRef<boolean>(true);

  const clearTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  };

  useEffect(() => clearTimers, []);

  useEffect(
    () => () => {
      if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    },
    [],
  );

  /*
    Bot reply reveal: any change of step, applied price, or language holds
    the newest bot bubble behind a typing indicator for one beat, then
    reveals it. The first render is exempt so the demo opens complete.
    Reduced motion skips the hold entirely.
  */
  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      return;
    }
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setBotTyping(false);
      return;
    }
    setBotTyping(true);
    if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => setBotTyping(false), 520);
    return () => {
      if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current);
    };
  }, [stage, quotedPrice, language]);

  /*
    Price cause and effect: when a new tasting price is applied, the sheet
    row and the bot bubble that quotes it carry a brief accent wash that
    settles into the persistent edited tint. Color only, no motion beyond
    the gated transition utilities, so it stays legible under reduced
    motion as a steady tint for the same window.
  */
  useEffect(() => {
    if (quotedPrice === DEFAULT_TASTING_PRICE) {
      setPriceFlash(false);
      return;
    }
    setPriceFlash(true);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => setPriceFlash(false), 1800);
    return () => {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    };
  }, [quotedPrice]);

  /*
    GT-257 Phase 1: validated parsing. A valid entry (commas and real
    decimals allowed) becomes the price the buttons apply; an invalid
    entry (zero, negative, blank, text) shows the error under the field
    and every action keeps the last valid quoted price. Nothing is
    silently stripped, reset, or clamped anymore.
  */
  const parsedInput = parsePriceInput(priceInput);
  const priceInvalid = !parsedInput.ok;
  const effectivePrice = parsedInput.ok ? parsedInput.value : quotedPrice;
  const priceDirty = effectivePrice !== quotedPrice;
  const priceEdited = quotedPrice !== DEFAULT_TASTING_PRICE;
  const formattedQuotedPrice = formatPhpPrice(quotedPrice);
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
      className="accent-ground relative overflow-hidden py-section sm:py-section-lg bg-accent"
    >
      {/* GT-242: the demo section is the page's one full-bleed moment.
          The product works on a stage of its own flat color, edge to
          edge, and the two white instruments (price sheet, Messenger
          preview) read as the lit desk on it. Decoration stays in the
          product's own geometry: a white dot field dissolving at the
          lower left and one oversized bubble outline at the upper
          right, both at whisper strength. */}
      <div
        aria-hidden="true"
        className="dot-grid-light absolute bottom-0 left-0 h-44 w-72 opacity-70"
        style={{
          maskImage:
            'radial-gradient(closest-side at 0% 100%, black, transparent)',
          WebkitMaskImage:
            'radial-gradient(closest-side at 0% 100%, black, transparent)',
        }}
      />
      {/* GT-243: the outline is cropped harder by the section's top and
          right edges and sits a step quieter, so it reads as a printed
          mark bleeding off the page instead of a shape floating over
          the heading hairline. */}
      <svg
        aria-hidden="true"
        className="absolute -right-12 -top-20 h-60 w-60 opacity-[0.08]"
        viewBox="0 0 24 24"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="0.7"
      >
        <path d="M5.5 3h13A2.5 2.5 0 0 1 21 5.5v8a2.5 2.5 0 0 1-2.5 2.5H12l-5.2 4.2c-.35.28-.8.02-.8-.4V16H5.5A2.5 2.5 0 0 1 3 13.5v-8A2.5 2.5 0 0 1 5.5 3Z" />
      </svg>
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <div className="flex items-center gap-3">
            <SectionChip num="01" tone="stage" />
            <span aria-hidden="true" className="h-px flex-1 bg-white/25" />
          </div>
          <h2 className="mt-5 text-heading-md sm:text-heading-lg font-semibold text-on-accent">
            {copy.heading}
          </h2>
          <p className="mt-4 text-lede leading-relaxed text-on-accent-muted">{copy.subtitle}</p>
        </div>

        {/* GT-246: the two instruments become one console. On a phone the
            sheet and the Messenger preview used to stack as two
            separately framed, separately shadowed cards, so the demo's
            cause (edit the price) and its effect (the bot's new answer)
            never read as one machine. They now share a single frame and
            a single stage shadow on the purple ground, divided by a
            hairline: side by side on desktop, stacked inside the same
            frame on a phone. Presentation only; every control, timer,
            and test id is exactly where it was. */}
        <div className="stage-card border-gradient-hairline mt-12 grid overflow-hidden rounded-[2rem] bg-card sm:mt-16 lg:grid-cols-12">
          {/* Left: Price Sheet + Controls */}
          <div className="p-6 sm:p-8 lg:col-span-5">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-line">
              <div className="flex items-center gap-2.5">
                <Tag className="h-4 w-4 text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <h3 className="text-sm font-semibold text-ink">{copy.sheetTitle}</h3>
              </div>
              <span className="text-xs font-medium text-muted">{copy.sheetTag}</span>
            </div>

            <div className="mt-4 divide-y divide-line">
              {priceSheet.map((item) => {
                const isTasting = item.id === 'tasting-set';
                const rowFlash = isTasting && priceFlash;
                const rowEdited = isTasting && priceEdited && !priceFlash;
                return (
                  <div
                    key={item.id}
                    className={`-mx-3 flex items-center justify-between gap-4 rounded-xl px-3 py-4 text-sm transition-colors duration-700 ease-press ${
                      rowFlash
                        ? 'bg-accent/15'
                        : rowEdited
                          ? 'bg-accent/[0.07]'
                          : 'bg-transparent'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2 text-ink">
                      {itemNames[item.id] ?? item.name}
                      {isTasting && priceEdited && (
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 shrink-0 rounded-full bg-accent"
                        />
                      )}
                    </span>
                    <span
                      className={`min-w-[5.5rem] text-right font-mono font-medium tabular-nums shrink-0 ${
                        isTasting && priceEdited ? 'font-semibold text-accent' : 'text-ink'
                      }`}
                    >
                      {formatPhpPrice(item.price)}
                    </span>
                  </div>
                );
              })}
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
                  <div
                    className={`mt-2 flex min-h-[48px] items-center rounded-2xl border bg-canvas px-4 transition-[border-color,box-shadow] duration-state ease-press focus-within:border-accent focus-within:shadow-[0_0_0_3px_rgba(82,32,129,0.16)] ${
                      priceInvalid
                        ? 'border-warning shadow-[0_0_0_3px_rgba(168,74,38,0.18)]'
                        : priceDirty
                          ? 'border-accent shadow-[0_0_0_3px_rgba(82,32,129,0.16)]'
                          : 'border-line-control'
                    }`}
                  >
                    <span className="font-mono text-base text-accent mr-2" aria-hidden="true">
                      ₱
                    </span>
                    <input
                      id="sample-tasting-price"
                      type="text"
                      inputMode="decimal"
                      value={priceInput}
                      onChange={(e) => setPriceInput(e.target.value)}
                      className="min-h-[48px] w-full bg-transparent font-mono text-base tabular-nums text-ink focus:outline-none"
                      aria-label={copy.priceAria}
                      aria-invalid={priceInvalid}
                      aria-describedby={priceInvalid ? 'sample-price-error' : undefined}
                    />
                    {priceDirty && !priceInvalid && (
                      <span
                        aria-hidden="true"
                        className="ml-2 h-2 w-2 shrink-0 rounded-full bg-accent"
                      />
                    )}
                  </div>
                  {priceInvalid && (
                    <p
                      id="sample-price-error"
                      role="alert"
                      data-testid="demo-price-error"
                      className="mt-2 text-xs font-medium leading-relaxed text-warning"
                    >
                      {copy.priceError}
                    </p>
                  )}
                </>
              )}

              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleAskAgain}
                  className={`min-h-[44px] min-w-[44px] rounded-full bg-accent px-6 py-2.5 text-sm font-semibold text-accent-ink shadow-press hover:bg-accent-hover active:translate-y-[2px] active:shadow-press-active transition-[background-color,transform,box-shadow] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card ${
                    priceDirty
                      ? 'shadow-[0_0_0_3px_rgba(82,32,129,0.22),0_10px_28px_-10px_rgba(82,32,129,0.35)]'
                      : ''
                  }`}
                >
                  {copy.askAgainBtn}
                </button>
                <button
                  type="button"
                  onClick={handleSeeBooking}
                  className="min-h-[44px] min-w-[44px] rounded-full border border-line-control bg-surface px-5 py-2.5 text-sm font-medium text-ink hover:border-accent/60 hover:bg-canvas active:translate-y-[1px] active:scale-[0.98] transition-[border-color,background-color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                >
                  {copy.seeBookingBtn}
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="min-h-[44px] min-w-[44px] rounded-full border border-line-control px-5 py-2.5 text-sm font-medium text-muted hover:border-accent/50 hover:text-ink active:translate-y-[1px] active:scale-[0.98] transition-[border-color,color,transform] duration-state ease-press whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-card"
                >
                  {copy.resetBtn}
                </button>
              </div>
            </div>
          </div>

          {/* Right: Messenger Preview. GT-246: inside the console it
              carries only the divider hairline, top on a phone, left on
              desktop; the frame and shadow belong to the console now. */}
          <div className="border-t border-line p-6 sm:p-8 lg:col-span-7 lg:border-l lg:border-t-0">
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
                className="inline-flex items-center gap-1 rounded-full border border-line-control bg-canvas p-1"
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

            {/* Step progression indicator: strictly Name -> Mobile -> Schedule.
                GT-246: the bordered panel box is gone. Inside the console
                the progress hairline, chips, and status sit directly on
                the card, so the Messenger half carries one control layer,
                not a box inside a card inside a frame. */}
            <div className="mt-5">
              <div
                aria-hidden="true"
                className="mb-3 h-1 overflow-hidden rounded-full bg-line/50"
              >
                <div
                  className="h-full rounded-full bg-accent transition-[width] duration-500 ease-press"
                  style={{
                    width: `${Math.max(0, ((activeStepIndex + 1) / BOOKING_STAGES.length) * 100)}%`,
                  }}
                />
              </div>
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
                            : 'border border-line-control bg-card text-muted hover:border-accent/45 hover:text-ink'
                      }`}
                    >
                      {copy.stepLabels[index]}
                    </button>
                  );
                })}
              </div>
              <p
                className={`mt-3 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors duration-state ease-press ${
                  conversation.confirmed
                    ? 'border-accent/45 bg-accent/10 text-accent'
                    : 'border-line bg-surface text-muted'
                }`}
                data-testid="demo-booking-status"
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    conversation.confirmed ? 'bg-accent' : 'bg-muted'
                  }`}
                />
                {stageStatusText}
              </p>
            </div>

            <div className="mt-6 space-y-4" data-testid="demo-chat-messages">
              {(botTyping
                ? conversation.messages.slice(0, -1)
                : conversation.messages
              ).map((msg) => {
                const quotesPrice =
                  msg.sender === 'bot' && msg.text.includes(formattedQuotedPrice);
                const bubbleFlash = quotesPrice && priceFlash;
                return (
                  <div
                    key={msg.id}
                    className={`bubble-in flex flex-col ${
                      msg.sender === 'customer' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed transition-colors duration-700 ease-press ${
                        msg.sender === 'customer'
                          ? 'border border-line/70 bg-surface text-ink shadow-[0_10px_28px_-14px_rgba(82,32,129,0.16)]'
                          : bubbleFlash
                            ? 'border border-accent/60 bg-accent/15 text-ink shadow-[0_10px_28px_-14px_rgba(82,32,129,0.16)]'
                            : 'border border-line bg-canvas text-ink shadow-[0_10px_28px_-14px_rgba(82,32,129,0.16)]'
                      }`}
                    >
                      {msg.text}
                    </div>
                    <span className="mt-1.5 font-mono text-xs tabular-nums text-muted">
                      {msg.sender === 'customer' ? copy.customerLabel : copy.botLabel} ·{' '}
                      {msg.timestamp}
                    </span>
                  </div>
                );
              })}
              {botTyping && <DemoTypingBubble />}
            </div>

            {conversation.confirmed && conversation.sync && !botTyping && (
              <div
                className="bubble-in mt-6 rounded-2xl border border-accent/35 bg-canvas p-4 sm:p-5 space-y-3 shadow-[inset_0_1px_0_rgba(248,249,253,0.05),0_18px_44px_-18px_rgba(82,32,129,0.22)]"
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

        <div className="mx-auto mt-12 sm:mt-16 max-w-3xl text-center space-y-4 text-base leading-relaxed text-on-accent">
          <p>{copy.belowPrimary}</p>
          <p className="text-sm text-on-accent-muted">{copy.belowSecondary}</p>
        </div>
      </div>
    </section>
  );
}

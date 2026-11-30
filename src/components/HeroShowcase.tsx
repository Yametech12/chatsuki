import { useEffect, useRef, useState } from 'react';
import { Bell, Calendar, CalendarCheck2, FileSpreadsheet, MessageSquare, Send } from 'lucide-react';
import type { SiteCopy } from '../i18n/copy';

interface HeroShowcaseProps {
  copy: SiteCopy['hero']['showcase'];
}

/*
  GT-233, "Ang Buhay nga Front Desk": the hero composition is a living front
  desk, not a poster. The sample conversation plays as a loop: the customer
  types, the bot shows a typing indicator and replies from the sheet, the
  booking details land, the confirmation card arrives, and the Calendar,
  Sheet, and Telegram rows light up in sequence before the loop rests and
  resets under a fade.

  The confirmation card sits in normal flow below the chat with real spacing
  (defect fix from the GT-233 sweep): the GT-232 overlap composition clipped
  the bot timestamp line at desktop width, so nothing overlaps or clips at
  any width now, during the loop or at rest.

  The loop pauses when the composition leaves the viewport, when the tab is
  hidden, and while the visitor hovers or focuses it. Under
  prefers-reduced-motion the completed state renders statically and no timer
  ever runs.
*/

const REST_PHASE = 13;
const FADE_PHASE = 14;
const PHASE_COUNT = 15;

function useManilaTime(): string {
  const [label, setLabel] = useState<string>(() =>
    new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Manila',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date()),
  );

  useEffect(() => {
    const format = () =>
      new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Manila',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      }).format(new Date());
    const id = window.setInterval(() => setLabel(format()), 15000);
    return () => window.clearInterval(id);
  }, []);

  return label;
}

function TypingIndicator() {
  return (
    <div className="flex flex-col items-start" aria-hidden="true">
      <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-sm border border-line bg-surface px-4 py-3 shadow-[0_10px_28px_-14px_rgba(82,32,129,0.16)]">
        <span className="typing-dot" />
        <span className="typing-dot" style={{ animationDelay: '150ms' }} />
        <span className="typing-dot" style={{ animationDelay: '300ms' }} />
      </div>
    </div>
  );
}

export function HeroShowcase({ copy }: HeroShowcaseProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [reducedMotion] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [inView, setInView] = useState(true);
  const [held, setHeld] = useState(false);
  const [docHidden, setDocHidden] = useState(false);
  const [phase, setPhase] = useState(0);
  const [typedQuote, setTypedQuote] = useState(0);
  const [typedBooking, setTypedBooking] = useState(0);
  const manilaTime = useManilaTime();

  const playing = !reducedMotion && inView && !held && !docHidden;
  const shown = reducedMotion ? REST_PHASE : phase;

  // A language switch restarts the conversation with the new copy.
  useEffect(() => {
    setPhase(0);
    setTypedQuote(0);
    setTypedBooking(0);
  }, [copy]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => setInView(entries[0]?.isIntersecting ?? true),
      { threshold: 0.15 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onVisibility = () => setDocHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const quoteDuration = 300 + copy.customerQuote.length * 24;
  const bookingDuration = 250 + copy.customerBooking.length * 14;

  useEffect(() => {
    if (!playing) return;
    const durations = [
      600, // lead-in: the desk sits open
      quoteDuration, // customer types the price question
      500, // question lands
      1100, // bot typing indicator
      950, // bot reply from the sheet
      bookingDuration, // customer types name, mobile, schedule
      450, // booking details land
      1000, // bot typing indicator
      650, // bot confirmation lands
      800, // confirmation card arrives
      550, // calendar row lights
      550, // sheet row lights
      550, // telegram row lights
      3600, // chip pops, the desk rests fully lit
      420, // fade out, then loop
    ];
    const id = window.setTimeout(() => {
      setPhase((current) => {
        const next = (current + 1) % PHASE_COUNT;
        if (next === 0) {
          setTypedQuote(0);
          setTypedBooking(0);
        }
        return next;
      });
    }, durations[phase]);
    return () => window.clearTimeout(id);
  }, [playing, phase, quoteDuration, bookingDuration]);

  // Character reveal while a customer message is typing.
  useEffect(() => {
    if (!playing) return;
    if (phase === 1 && typedQuote < copy.customerQuote.length) {
      const id = window.setTimeout(() => setTypedQuote((c) => c + 1), 24);
      return () => window.clearTimeout(id);
    }
    if (phase === 5 && typedBooking < copy.customerBooking.length) {
      const id = window.setTimeout(() => setTypedBooking((c) => c + 1), 14);
      return () => window.clearTimeout(id);
    }
  }, [playing, phase, typedQuote, typedBooking, copy]);

  const quoteText =
    phase === 1 ? copy.customerQuote.slice(0, typedQuote) : copy.customerQuote;
  const bookingText =
    phase === 5 ? copy.customerBooking.slice(0, typedBooking) : copy.customerBooking;
  const stageOpacity = shown === FADE_PHASE ? 0 : 1;

  return (
    <div
      ref={rootRef}
      className="relative mx-auto lg:mx-0 lg:ml-auto w-full max-w-[620px]"
      data-testid="hero-2d-showcase"
      onPointerEnter={() => setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      {/* Breathing brand glow (GT-233, recolored GT-237, flattened
          GT-239): a flat disc of the mascot's blue at low strength,
          softened by a blur filter, behind the composition. The
          confirmed state (confirmation card edge, its Telegram chip) and
          the small presence dot on the bot avatar carry the accent from
          the same family. */}
      <div
        aria-hidden="true"
        className="hero-glow-breathe pointer-events-none absolute -inset-4 rounded-[32px]"
        style={{
          background: 'rgba(68, 89, 244, 0.10)',
          filter: 'blur(40px)',
        }}
      />

      {/* GT-238 floor shadow, GT-239 flattened: a soft violet ellipse
          pooled under the stacked cards. Decorative only; it grounds
          the composition on the bright right side of the photo where
          the scrims open up. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-8 left-[8%] right-[4%] h-16 rounded-[100%]"
        style={{
          background: 'rgba(82, 32, 129, 0.20)',
          filter: 'blur(10px)',
        }}
      />

      {/* Messenger Conversation Card. GT-238 depth pass: the frame is the
          1px hairline over the surface tone (GT-239: flat deep purple),
          and the shadow stacks an inset top highlight, the deep drop,
          and a soft violet ambient cast, so the card lifts off the photo
          backdrop instead of sitting in it. The confirmation card below
          keeps the stronger cast, so it still reads as the payoff.
          GT-246: the card's ground is white now, not the surface tone.
          Surface on the hero's lavender field sat within a few percent
          of the backdrop, so the whole composition read as pastel fog;
          on white, the bot bubbles take the surface tint instead, which
          keeps the two voices separated inside the card. */}
      <div className="border-gradient-hairline border-gradient-hairline-surface relative rounded-3xl bg-card p-5 sm:p-7 shadow-[inset_0_1px_0_rgba(248,249,253,0.07),0_24px_64px_-16px_rgba(82,32,129,0.28),0_0_88px_-28px_rgba(82,32,129,0.28)]">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-line">
          <div className="flex items-center gap-3 min-w-0">
            <span className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-card text-muted shadow-[inset_0_1px_0_rgba(248,249,253,0.08)]">
              <MessageSquare className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              <span
                aria-hidden="true"
                className="absolute -bottom-1 -right-1 inline-flex rounded-full"
                style={{ boxShadow: '0 0 0 2px var(--color-card)' }}
              >
                <span className="pulse-dot">
                  <span className="pulse-ring" />
                </span>
              </span>
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">
                {copy.businessName}
              </p>
              <p className="truncate text-xs font-medium text-muted">{copy.sampleMeta}</p>
            </div>
          </div>

          <span className="font-mono text-xs font-medium tabular-nums text-muted whitespace-nowrap shrink-0">
            {manilaTime}
          </span>
        </div>

        <div
          className="hero-stage-fade mt-3 space-y-2.5 text-sm leading-relaxed"
          style={{ opacity: stageOpacity }}
        >
          {/* Customer price inquiry, typed in live */}
          {shown >= 1 && (
            <div className="flex flex-col items-end">
              <div className="max-w-[88%] rounded-2xl rounded-br-sm border border-line/70 bg-card px-4 py-2.5 text-ink shadow-[0_10px_28px_-14px_rgba(82,32,129,0.16)]">
                {quoteText}
                {phase === 1 && typedQuote < copy.customerQuote.length && (
                  <span className="type-caret" aria-hidden="true" />
                )}
              </div>
            </div>
          )}

          {/* Bot typing, then the reply from the sheet */}
          {shown === 3 && <TypingIndicator />}
          {shown >= 4 && (
            <div className="bubble-in flex flex-col items-start">
              <div className="max-w-[92%] rounded-2xl rounded-bl-sm border border-line bg-surface px-4 py-2.5 text-ink shadow-[0_10px_28px_-14px_rgba(82,32,129,0.16)]">
                {copy.botQuote}
              </div>
            </div>
          )}

          {/* Customer sends name, mobile, schedule, typed in live */}
          {shown >= 5 && (
            <div className="flex flex-col items-end">
              <div className="max-w-[92%] rounded-2xl rounded-br-sm border border-line/70 bg-card px-4 py-2.5 text-ink font-mono text-xs tabular-nums shadow-[0_10px_28px_-14px_rgba(82,32,129,0.16)]">
                {bookingText}
                {phase === 5 && typedBooking < copy.customerBooking.length && (
                  <span className="type-caret" aria-hidden="true" />
                )}
              </div>
            </div>
          )}

          {/* Bot typing, then the confirmation */}
          {shown === 7 && <TypingIndicator />}
          {shown >= 8 && (
            <div className="bubble-in flex flex-col items-start">
              <div className="max-w-[92%] rounded-2xl rounded-bl-sm border border-line bg-surface px-4 py-2.5 text-ink shadow-[0_10px_28px_-14px_rgba(82,32,129,0.16)]">
                {copy.botConfirmed}
              </div>
              <span className="mt-1.5 font-mono text-xs tabular-nums text-muted">
                {copy.botLabel} · {manilaTime}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Sample Booking Confirmation Card, stacked below the chat with real
          spacing (GT-233 defect fix): it can never overlap or clip the chat
          at any width. Its entrance stays the page's signature effect (see
          index.css, hero-confirm-sequence), and its rows light in sequence:
          Calendar, then Sheet, then Telegram, then the chip. */}
      {shown >= 9 && (
        <div
          className="hero-confirm-sequence hero-stage-fade border-gradient-hairline relative ml-3 sm:ml-12 mt-5 sm:mt-6 rounded-2xl bg-card p-4 sm:p-6 shadow-[inset_0_1px_0_rgba(248,249,253,0.07),0_28px_72px_-12px_rgba(82,32,129,0.30),0_0_72px_-22px_rgba(82,32,129,0.25)]"
          style={{ opacity: stageOpacity }}
        >
          {/* GT-242: the confirmation is the desk's own message in the
              composition, so it carries the bubble tail at its top edge,
              in its own surface and frame tone. */}
          <span
            aria-hidden="true"
            className="absolute -top-[9px] left-10 h-4 w-4 rotate-45 rounded-[4px] border-l border-t bg-card"
            style={{
              borderColor:
                'color-mix(in srgb, var(--color-brand-deep) 42%, var(--color-line))',
            }}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-line">
            <div className="flex items-center gap-3 min-w-0">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent/40 bg-surface text-accent">
                <CalendarCheck2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium text-muted">{copy.confirmedMeta}</p>
                <p className="truncate text-sm font-semibold text-ink">
                  {copy.confirmedTitle}
                </p>
              </div>
            </div>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-surface px-3 py-1 text-xs font-semibold text-accent whitespace-nowrap shrink-0 ${
                shown >= REST_PHASE ? 'hero-confirm-chip' : 'opacity-40'
              }`}
            >
              <Send className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{copy.telegramChip}</span>
            </span>
          </div>

          <dl className="mt-3 space-y-2 text-xs leading-relaxed">
            <div
              className={`sync-row flex items-start gap-2.5 ${shown >= 10 ? 'is-lit' : ''}`}
            >
              <Calendar
                className="sync-row-icon mt-0.5 h-4 w-4 shrink-0 text-muted"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <dt className="inline font-semibold text-ink">{copy.calendarLabel}: </dt>
                <dd className="inline text-muted tabular-nums">{copy.calendarValue}</dd>
              </div>
            </div>

            <div
              className={`sync-row flex items-start gap-2.5 ${shown >= 11 ? 'is-lit' : ''}`}
            >
              <FileSpreadsheet
                className="sync-row-icon mt-0.5 h-4 w-4 shrink-0 text-muted"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <dt className="inline font-semibold text-ink">{copy.sheetLabel}: </dt>
                <dd className="inline text-muted font-mono tabular-nums">{copy.sheetValue}</dd>
              </div>
            </div>

            <div
              className={`sync-row flex items-start gap-2.5 pt-2 border-t border-line ${
                shown >= 12 ? 'is-lit' : ''
              }`}
            >
              <Bell
                className="sync-row-icon mt-0.5 h-4 w-4 shrink-0 text-muted"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <dt className="inline font-semibold text-ink">{copy.telegramValue} · </dt>
                <dd className="inline text-muted">{copy.reminderLine}</dd>
              </div>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}

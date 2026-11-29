import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Send, X } from 'lucide-react';
import type { SiteCopy, SiteLanguage } from '../i18n/copy';
import {
  answerQuestion,
  buildLeadSummary,
  isValidMobile,
  leadCancelled,
  leadMobileRetry,
  leadPrompt,
  matchTopic,
  normalizeMobile,
  type LeadData,
  type LeadStep,
} from '../utils/siteBot';
import {
  CHAT_SESSION_CAP,
  getBotReply,
  type ChatTurn,
} from '../utils/chatClient';
import { deliverLead } from '../lib/leadDelivery';

interface ChatWidgetProps {
  copy: SiteCopy['widget'];
  language: SiteLanguage;
  onStartPilot: () => void;
}

/*
  GT-233: the in-site front desk. A floating button carrying the owner
  brand mark (GT-237; with the same presence pulse as the hero bot
  avatar) opens a phone-style panel: on
  phones a bottom sheet over a scrim, on desktop a 380px panel anchored
  bottom right. About 1.2 seconds after first load a greeting bubble
  appears beside the button, once per session; the panel never auto-opens.

  Answers come from the Gemini-backed /api/chat route; any failure falls
  back silently to the rule-based siteBot sheet (see chatClient). The
  Start a pilot path runs the product's own lead flow: full name, mobile,
  business type, preferred schedule. On completion the lead is delivered
  to the Supabase leads table when configured (GT-236); the closing
  summary reports the true outcome, sent to the team, or, when delivery
  is unavailable, plainly on device only with the support email.
*/

const GREETING_STORAGE_KEY = 'chatsuki_greeting_seen';
const NEXT_STEP: Record<LeadStep, LeadStep | null> = {
  name: 'mobile',
  mobile: 'businessType',
  businessType: 'schedule',
  schedule: null,
};

export function ChatWidget({ copy, language, onStartPilot }: ChatWidgetProps) {
  const [open, setOpen] = useState(false);
  const [greetingVisible, setGreetingVisible] = useState(false);
  const [messages, setMessages] = useState<ChatTurn[]>([
    { role: 'bot', text: copy.greeting },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [userCount, setUserCount] = useState(0);
  const [leadStep, setLeadStep] = useState<LeadStep | null>(null);
  const [leadData, setLeadData] = useState<LeadData>({});
  const [leadDone, setLeadDone] = useState(false);
  const [reducedMotion] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const interactedRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Until the visitor interacts, the greeting follows the language toggle.
  useEffect(() => {
    if (!interactedRef.current) {
      setMessages([{ role: 'bot', text: copy.greeting }]);
    }
  }, [copy.greeting]);

  // Greeting bubble: once per session, shortly after first load.
  useEffect(() => {
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(GREETING_STORAGE_KEY) === '1';
    } catch {
      seen = false;
    }
    if (seen) return;
    const id = window.setTimeout(() => setGreetingVisible(true), 1200);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, sending, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      inputRef.current?.focus({ preventScroll: true });
    }
    return () => document.removeEventListener('keydown', onKey);
  }, [open ]);

  const markGreetingSeen = () => {
    setGreetingVisible(false);
    try {
      window.sessionStorage.setItem(GREETING_STORAGE_KEY, '1');
    } catch {
      // Storage can fail in restricted contexts; the bubble just reappears
      // on the next full page load, which is acceptable.
    }
  };

  const openPanel = () => {
    markGreetingSeen();
    setOpen(true);
  };

  const pushBot = (text: string) => {
    setMessages((current) => [...current, { role: 'bot', text }]);
  };

  const beginLead = () => {
    interactedRef.current = true;
    setLeadData({});
    setLeadDone(false);
    setLeadStep('name');
    pushBot(answerQuestion('start a pilot', language).text);
    pushBot(leadPrompt('name', language, {}));
  };

  const handleLeadAnswer = async (text: string) => {
    if (!leadStep) return;
    const next: LeadData = { ...leadData };

    if (leadStep === 'name') {
      if (text.trim().length < 2) {
        pushBot(leadPrompt('name', language, {}));
        return;
      }
      next.name = text.trim();
    } else if (leadStep === 'mobile') {
      if (!isValidMobile(text)) {
        pushBot(leadMobileRetry(language));
        return;
      }
      next.mobile = normalizeMobile(text);
    } else if (leadStep === 'businessType') {
      next.businessType = text.trim();
    } else {
      next.schedule = text.trim();
    }

    setLeadData(next);
    const following = NEXT_STEP[leadStep];
    if (following) {
      setLeadStep(following);
      pushBot(leadPrompt(following, language, next));
    } else {
      setLeadStep(null);
      setLeadDone(true);
      const delivery = await deliverLead(next, language);
      pushBot(buildLeadSummary(next, language, delivery));
    }
  };

  const sendText = async (raw: string) => {
    const text = raw.trim();
    if (!text || sending) return;
    interactedRef.current = true;
    markGreetingSeen();
    setMessages((current) => [...current, { role: 'user', text }]);

    if (leadStep) {
      await handleLeadAnswer(text);
      return;
    }
    if (matchTopic(text) === 'start') {
      beginLead();
      return;
    }

    const history: ChatTurn[] = [...messages, { role: 'user', text }];
    const count = userCount + 1;
    setUserCount(count);
    if (count > CHAT_SESSION_CAP) {
      pushBot(copy.capReached);
      return;
    }

    setSending(true);
    const startedAt = Date.now();
    const { text: reply } = await getBotReply(history, language);
    if (!reducedMotion) {
      const wait = 500 - (Date.now() - startedAt);
      if (wait > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, wait));
      }
    }
    setSending(false);
    pushBot(reply);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const value = input;
    setInput('');
    void sendText(value);
  };

  const chips: Array<{ label: string; action: () => void }> = [
    { label: copy.chipsPrices, action: () => void sendText(copy.chipsPrices) },
    { label: copy.chipsHow, action: () => void sendText(copy.chipsHow) },
    { label: copy.chipsWho, action: () => void sendText(copy.chipsWho) },
    { label: copy.chipsStart, action: () => beginLead() },
  ];

  return (
    <>
      {/* Greeting bubble, once per session */}
      {greetingVisible && !open && (
        <div className="bubble-in fixed bottom-24 right-4 sm:right-5 z-40 max-w-[260px] rounded-2xl rounded-br-sm border border-line bg-card p-4 pr-10 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.65)]">
          <button
            type="button"
            onClick={openPanel}
            className="absolute inset-0 rounded-2xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            aria-label={copy.openLabel}
            tabIndex={-1}
          />
          <p className="relative text-sm leading-relaxed text-ink">{copy.greeting}</p>
          <button
            type="button"
            onClick={markGreetingSeen}
            aria-label={copy.dismissLabel}
            className="absolute right-2 top-2 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-ink active:scale-[0.95] transition-[color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Floating front desk button */}
      <button
        type="button"
        onClick={() => (open ? setOpen(false) : openPanel())}
        aria-label={open ? copy.closeLabel : copy.openLabel}
        aria-expanded={open}
        className={`fixed bottom-5 right-4 sm:right-5 z-50 inline-flex h-14 w-14 items-center justify-center rounded-full shadow-[0_16px_40px_-8px_rgba(8,3,20,0.7)] active:translate-y-[1px] active:scale-[0.97] transition-[filter,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas ${
          open
            ? 'bg-brand-gradient text-white hover:brightness-110'
            : 'overflow-hidden hover:brightness-105'
        }`}
      >
        {open ? (
          <X className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <img
            src="/brand/icon-192.png"
            alt=""
            width={192}
            height={192}
            className="h-full w-full object-cover"
          />
        )}
        {!open && (
          <span
            aria-hidden="true"
            className="absolute right-0.5 top-0.5 inline-flex rounded-full"
            style={{ boxShadow: '0 0 0 2px var(--color-canvas)' }}
          >
            <span className="pulse-dot">
              <span className="pulse-ring" />
            </span>
          </span>
        )}
      </button>

      {/* Mobile scrim */}
      {open && (
        <button
          type="button"
          aria-hidden="true"
          tabIndex={-1}
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 cursor-default sm:hidden"
        />
      )}

      {/* Chat panel: bottom sheet on phones, anchored panel on desktop */}
      {open && (
        <section
          aria-label={copy.title}
          className="fixed z-50 left-3 right-3 bottom-3 flex h-[min(600px,82dvh)] flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-[0_28px_72px_rgba(0,0,0,0.82)] sm:left-auto sm:right-5 sm:bottom-24 sm:h-[560px] sm:max-h-[78dvh] sm:w-[380px]"
        >
          <header className="flex items-center gap-3 border-b border-line px-5 py-4">
            <span className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/40 bg-card text-accent">
              <img
                src="/brand/icon-192.png"
                alt=""
                width={192}
                height={192}
                className="h-8 w-8 rounded-lg"
              />
              <span
                aria-hidden="true"
                className="absolute -bottom-1 -right-1 inline-flex rounded-full"
                style={{ boxShadow: '0 0 0 2px var(--color-surface)' }}
              >
                <span className="pulse-dot">
                  <span className="pulse-ring" />
                </span>
              </span>
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">{copy.title}</p>
              <p className="text-xs font-medium text-muted">{copy.onlineLabel}</p>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={copy.closeLabel}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink active:scale-[0.95] transition-[color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </header>

          <div
            ref={scrollRef}
            className="flex-1 space-y-3 overflow-y-auto px-4 py-4"
            aria-live="polite"
          >
            {messages.map((message, index) => (
              <div
                key={index}
                className={`bubble-in flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    message.role === 'user'
                      ? 'rounded-br-sm bg-card text-ink'
                      : 'rounded-bl-sm border border-line bg-canvas text-ink'
                  }`}
                >
                  {message.text}
                </div>
              </div>
            ))}
            {sending && (
              <div className="flex justify-start" aria-hidden="true">
                <div className="inline-flex items-center gap-1.5 rounded-2xl rounded-bl-sm border border-line bg-canvas px-4 py-3">
                  <span className="typing-dot" />
                  <span className="typing-dot" style={{ animationDelay: '150ms' }} />
                  <span className="typing-dot" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-line px-4 py-3">
            {leadStep ? (
              <div className="mb-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setLeadStep(null);
                    pushBot(leadCancelled(language));
                  }}
                  className="min-h-[44px] rounded-full border border-line bg-card px-4 py-2 text-xs font-semibold text-muted hover:border-accent/45 hover:text-ink active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {copy.leadCancelLabel}
                </button>
              </div>
            ) : userCount === 0 && !leadDone ? (
              <div className="mb-3 flex flex-wrap gap-2">
                {chips.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={chip.action}
                    className="min-h-[44px] rounded-full border border-line bg-card px-4 py-2 text-xs font-semibold text-muted hover:border-accent/45 hover:text-ink active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            ) : leadDone ? (
              <div className="mb-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onStartPilot();
                  }}
                  className="btn-primary px-5 py-2 text-xs"
                >
                  {copy.chipsStart}
                </button>
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <label htmlFor="chatsuki-widget-input" className="sr-only">
                {copy.inputLabel}
              </label>
              <input
                ref={inputRef}
                id="chatsuki-widget-input"
                type="text"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder={copy.inputPlaceholder}
                autoComplete="off"
                className="field-input px-4 text-sm"
              />
              <button
                type="submit"
                disabled={sending || input.trim().length === 0}
                aria-label={copy.sendLabel}
                className="btn-primary inline-flex shrink-0 items-center justify-center px-3.5"
              >
                <Send className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </form>
          </div>
        </section>
      )}
    </>
  );
}

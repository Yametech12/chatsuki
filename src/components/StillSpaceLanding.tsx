import {
  Fragment,
  type FormEvent,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  ArrowRight,
  Compass,
  Layers,
  MessageCircleQuestion,
  Monitor,
  Store,
  Tag,
  User,
} from 'lucide-react';
import type { LoginPlan, SiteLanguage } from '../i18n/copy';
import {
  PILOT_BALANCE_PHP,
  PILOT_DEPOSIT_PHP,
  PILOT_PRICE_PHP,
  REGULAR_PRICE_PHP,
  SUPPORT_EMAIL,
  formatPeso,
} from '../lib/businessFacts';
import { answerQuestion } from '../utils/siteBot';
import { WorkspacePreview } from './WorkspacePreview';
import '../still-space.css';

/*
  GT-269: the Still Space / Indigo Evening landing, ported from Egris's
  finalized single-file direction (final-still-space-indigo-evening.html).
  Presentation is Egris's; the wiring is the production landing's:

  - The EN/TL toggle drives the App-level language state, so the chat
    widget, login, and dashboard follow the same language (and the
    choice persists in localStorage through App's handler).
  - The scripted demo chat stays a labeled demo, exactly as Egris
    framed it. The real chat lives in the floating ChatWidget, which
    App mounts alongside this component and leaves untouched.
  - Pricing card buttons and the nav Log in entry call onStartPilot,
    the same openLogin path the old PilotPricing and nav used, so the
    pilot signup and lead flow survive the reskin.
  - Footer Privacy and Terms open the existing LegalModal.
  - The preview palette switcher is removed; Indigo Evening only.
*/

const strings: Record<'en', Record<string, string>> = {
  en: {
    navHow: 'How it works', navDemo: 'Demo', navPreview: 'The desk at work', navPricing: 'Pricing', navFaq: 'Questions', navCta: 'See the demo',
    heroStatement: 'For shops on Messenger.',
    heroEyebrow: 'Philippine Messenger front desk',
    heroGloss: 'Answers in seconds, books the table, saves the lead.',
    heroNoteA: 'Pilot:', heroNoteB: 'one-time. No monthly fee.',
    heroCite: 'Your part: send your price list and business hours, then sign in with your own accounts.',
    secLabel1: 'Three steps', secLabel2: 'Demo', secLabel3: 'One-time', secLabel4: 'Questions',
    footSignoff: 'Your shop\'s Messenger front desk. Start with the pilot.',
    footStart: `Start the ${formatPeso(PILOT_PRICE_PHP)} pilot`,
    footStartPilot: 'Start the pilot',
    footProduct: 'Product', footDevelopers: 'Developers', footLegal: 'Legal',
    footSupport: 'Support', footFaq: 'FAQ', footEmail: SUPPORT_EMAIL,
    footBrand: 'A Messenger front desk for Philippine local businesses.',
    heroH1: 'Your shop\'s Messenger front desk.',
    heroSub: 'Chatsuki is built to answer your customers on Messenger, book their table or order, and save the lead to your dashboard. Your part takes about 15 minutes.',
    heroCta1: 'See the demo', heroCta2: 'See pricing',
    heroStart: `Start with the ${formatPeso(PILOT_PRICE_PHP)} pilot`,
    demoCta: 'See pricing and start',
    howHead: 'How it works',
    howSub: 'Your customer stays on Messenger. Nothing new to install, nothing new to learn.',
    step1Title: 'Connect', step1b: 'Link your Page during setup. Messenger answering is switched on for your Page during your live walkthrough.',
    step2Title: 'Answer', step2b: "Hours, prices, and bookings, in English or Tagalog. It asks for the customer's name, mobile number, party size, and preferred schedule.",
    step3Title: 'Save the lead', step3b: 'Name, order, and booking, ready for you to follow up the same day.',
    demoHead: 'See a demo conversation',
    demoSub: 'This demo chat starts scripted, using our fictional demo café, Kape Kalma. Type your own question below and the desk answers about Chatsuki.',
    demoHours: 'Kape Kalma opens at 8 in the morning and closes at 9 in the evening.',
    demoTypes: 'The same desk answers for salons, clinics, and pickleball courts, not only cafés.',
    demoPlaceholder: 'Try: pilot price, how it works...',
    demoSend: 'Send',
    chatHead: 'Kape Kalma · Messenger',
    demoTag: 'Demo',
    whoCustomer: 'Customer', whoChatsuki: 'Chatsuki',
    bubble1: 'Hi! What time do you open?',
    bubble2: 'Hello! Kape Kalma opens at 8 in the morning and closes at 9 in the evening. Would you like to book a table?',
    bubble3: 'Yes, for two, tomorrow at 6.',
    bubble4: 'Noted. May I have your name, please?',
    bubble5: 'Ana Santos.',
    bubble6: 'Thank you, Ana. Your table for two tomorrow at 6 is booked. See you then.',
    chatCaption: 'Demo conversation. Kape Kalma is a fictional café inside this demo.',
    leadNote: 'Lead captured: Ana Santos, table for two, tomorrow 6pm.',
    privacyLine: 'Names, contact details, and booking details are saved to the business dashboard for follow-up.',
    pricingHead: 'Pricing',
    pricingSub: 'Pay once. No monthly fee. Pick where to start.',
    pricingDefine: 'Pilot is your first setup. A deposit holds your pilot slot. Regular is the same setup, paid once in full.',
    pricingSigninNote: 'Every button above opens sign-in. No payment is taken on this page.',
    afterStartHead: 'After you start',
    afterStart1: 'Send your price list and business hours, then sign in with your own accounts.',
    afterStart2: 'We load your price list, connect your accounts, and prepare bookings on your Page.',
    afterStart3: `A live walkthrough together, where we show you the desk at work. The remaining ${formatPeso(PILOT_BALANCE_PHP)} is due only at that walkthrough.`,
    pilotSplit: `${formatPeso(PILOT_DEPOSIT_PHP)} now, ${formatPeso(PILOT_BALANCE_PHP)} at the walkthrough`,
    depositSum: `${formatPeso(PILOT_DEPOSIT_PHP)} + ${formatPeso(PILOT_BALANCE_PHP)} = ${formatPeso(PILOT_PRICE_PHP)}`,
    priceDesc1: 'Page connected, hours, prices, and bookings loaded, dashboard ready, at the pilot price.',
    /* GT-354: the literal heading above the Pilot and Regular
       "What you get" lists. */
    whatYouGet: 'What you get',
    pilotGet1: 'Facebook Page connected for you',
    pilotGet2: 'Your hours, prices, and bookings loaded',
    pilotGet3: 'Setup done with you in a live walkthrough',
    pilotGet4: 'Dashboard ready for your leads and bookings',
    pilotGet5: 'Free web desk included for browser chats and bookings',
    priceDesc2: `Sign in to reserve your pilot slot. The remaining ${formatPeso(PILOT_BALANCE_PHP)} is due only at the live walkthrough, once you have seen the desk at work on your Page.`,
    priceDesc3: 'Page connected, hours, prices, and bookings loaded, dashboard ready, paid once in full.',
    storyPilot: 'For a café, salon, or shop answering its first month of Messenger by hand.',
    storyDeposit: 'For a business that wants its pilot slot held while it gathers its price list.',
    storyRegular: 'For a business that wants the same setup, paid once in full.',
    priceCta1: `Start the ${formatPeso(PILOT_PRICE_PHP)} pilot`, priceCta2: `Reserve my slot, ${formatPeso(PILOT_DEPOSIT_PHP)}`, priceCta3: `Book regular setup, ${formatPeso(REGULAR_PRICE_PHP)}`,
    faqHead: 'Frequently asked questions',
    faqSub: 'Short answers on what Chatsuki is, what it costs, and how to start.',
    faqQ1: 'What is Chatsuki?',
    faqA1: 'Chatsuki is a Messenger front desk for Philippine local businesses. It answers customers on your Facebook Page, quotes prices from your own price sheet, and helps collect bookings.',
    faqQ2: 'How much does it cost?',
    faqA2: `The Pilot is ${formatPeso(PILOT_PRICE_PHP)} one-time. You can hold a pilot slot with a ${formatPeso(PILOT_DEPOSIT_PHP)} deposit. The Regular setup is ${formatPeso(REGULAR_PRICE_PHP)} one-time.`,
    faqQ3: 'How do I start?',
    faqA3: `Use the Start the ${formatPeso(PILOT_PRICE_PHP)} pilot button in Pricing, or the Log in button at the top. Both open the sign-in and pilot signup.`,
    faqQ4: 'What is the free web desk?',
    faqA4: 'Each business also gets a free web desk: a page in the browser where customers can chat with the business front desk, alongside Messenger.',
    faqQ5: 'How do payments and refunds work?',
    faqA5: `Chatsuki has not published a refund or cancellation policy. For payment questions, email ${SUPPORT_EMAIL} and the support team will help you directly.`,
    faqQ6: 'How do I get support?',
    faqA6: `Email ${SUPPORT_EMAIL} for support.`,
  },
};

/*
  GT-352 contract with the widget worker: siteBot's answerQuestion
  takes an optional demo context as the third argument, so the
  existing (input, language) call shape is preserved. The merged
  siteBot.ts carries (input, language, context = 'widget'), and this
  call passes 'demo' through as written.
*/
type AnswerQuestionWithContext = (
  input: string,
  language: SiteLanguage,
  context?: 'demo' | 'widget',
) => { topic: string; text: string };
const answerQuestionInDemoContext = answerQuestion as unknown as AnswerQuestionWithContext;

/*
  GT-352 (S-351-02, A-351-03): demo-context answers. The demo is a
  café conversation, so café questions typed into it get the
  scripted café answers instead of the Chatsuki sheet or its
  fallback: hours questions get the scripted hours bubble, booking
  questions get the scripted booking reply, and café menu or price
  questions get the demo price sheet quoted (the three items from
  demoBot INITIAL_PRICE_SHEET). The old line claimed the café had
  no menu or prices to quote even though the sheet lists them, so
  it contradicted the siteBot tasting-set answer. Anything else
  falls through to siteBot in demo context.
  "Book a setup call" is deliberately excluded from the booking
  branch: it is a Chatsuki question for the siteBot start answer,
  not a table booking.
*/
const DEMO_CAFE_PRICE_ANSWER = `Kape Kalma is our fictional demo café. Its price sheet lists the Barista Tasting Set (2 pax) at ${formatPeso(1500)}, the Private Lounge Table (4 pax) at ${formatPeso(1500)}, and the Pastry & Pour-Over Pairing at ${formatPeso(1400)}. The ${formatPeso(PILOT_PRICE_PHP)} figure is the Chatsuki pilot setup, not a coffee price.`;

export const DEMO_EXAMPLE_QUESTIONS = [
  'What time do you open?',
  'How much is the pilot?',
  'How do I start?',
];

export function answerDemoQuestion(question: string, language: SiteLanguage): string {
  const text = question.toLowerCase();
  const trimmed = text.trim();
  const isHours =
    text.includes('hour') ||
    text.includes('what time') ||
    text.includes('when do you') ||
    text.includes('open at') ||
    text.includes('close at') ||
    text.includes('opening time') ||
    text.includes('closing time') ||
    trimmed === 'open' ||
    trimmed === 'close';
  if (isHours) return strings.en.bubble2;
  const isBooking =
    text.includes('book a table') ||
    text.includes('book for') ||
    text.includes('a booking') ||
    text.includes('booking') ||
    text.includes('tomorrow') ||
    text.includes('table for') ||
    (text.includes('book') && !text.includes('setup') && !text.includes('call'));
  if (isBooking) return strings.en.bubble4;
  const isCafeMenu =
    text.includes('coffee') ||
    text.includes('menu') ||
    text.includes('deliver') ||
    text.includes('latte') ||
    text.includes('cappuccino') ||
    text.includes('espresso') ||
    text.includes('food') ||
    text.includes('drink');
  if (isCafeMenu) return DEMO_CAFE_PRICE_ANSWER;
  return answerQuestionInDemoContext(question, language, 'demo').text;
}

/*
  GT-352 (A-351-12): a demo question typed before hydration is
  submitted by the snapshot form as a GET to /#demo with the
  question in the `q` parameter. Read it back on mount so the
  question is answered instead of lost to the reload.
*/
export function readPreHydrationDemoQuestion(search: string): string | null {
  if (!search) return null;
  const raw = new URLSearchParams(search).get('q');
  const question = (raw ?? '').trim();
  return question ? question : null;
}

/*
  GT-352 (A-351-20): FAQ answers carry the support email as a
  tappable mailto link instead of plain text the visitor must
  retype. Only the email itself becomes a link; the rest of the
  answer renders as before.
*/
function renderFaqAnswerWithEmail(text: string) {
  const parts = text.split(SUPPORT_EMAIL);
  if (parts.length < 2) return text;
  return (
    <>
      {parts[0]}
      <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
      {parts.slice(1).join(SUPPORT_EMAIL)}
    </>
  );
}

{/*
  GT-275: the hand-drawn CatMark SVG that used to sit in the hero is
  retired. The hero mascot renders the official cat badge asset
  (brandIconSrc), the same mark as the header tile, footer seal,
  and chat widget, per the owner's logo completion order.
*/}

export interface StillSpaceLandingProps {
  language: SiteLanguage;
  onLanguageChange: (language: SiteLanguage) => void;
  /* GT-272: pricing buttons pass the plan they were tapped from; the
     header Log in entry passes no plan and keeps the pilot default. */
  onStartPilot: (plan?: LoginPlan) => void;
  loginLabel: string;
  privacyLabel: string;
  termsLabel: string;
  onOpenLegal: (doc: 'privacy' | 'terms') => void;
  brandIconSrc: string;
}

export function StillSpaceLanding({
  language,
  onStartPilot,
  loginLabel,
  privacyLabel,
  termsLabel,
  onOpenLegal,
  brandIconSrc,
}: StillSpaceLandingProps) {
  const t = strings.en;
  /* GT-352 (fresh-eye follow-up): every in-page scroll control
     that sits above the open chat sheet tells the widget to close
     first, so the tap scrolls to a section the visitor can actually
     see instead of scrolling behind the opaque sheet. */
  const closeChatSheet = () => {
    window.dispatchEvent(new Event('chatsuki:close-chat'));
  };
  const rootRef = useRef<HTMLDivElement>(null);
  /* Mission 12 improvement 1: the demo composer. The visitor's own
     words join the scripted exchange, answered by the same siteBot
     path the widget uses (answerQuestion), from the Chatsuki answer
     sheet. The reply keeps the scripted 1800 ms beat. */
  const [demoInput, setDemoInput] = useState('');
  const [demoExchanges, setDemoExchanges] = useState<
    Array<{ id: number; question: string; answer: string }>
  >([]);
  const demoExchangeId = useRef(0);
  /* GT-352 (NA2): the in-flight guard, mirroring the widget's
     sending guard. The ref answers synchronously, so a double-tap
     inside one render cannot append a duplicate exchange; the
     state drives the Send button's disabled state. */
  const [demoSending, setDemoSending] = useState(false);
  const demoInFlightRef = useRef(false);
  /* GT-352 (improvement 17): the typing indicator shown during
     the 1800 ms typed-answer wait. */
  const [demoTyping, setDemoTyping] = useState(false);
  const demoFrameRef = useRef<HTMLDivElement>(null);
  /* GT-352 (NA9): refs for the phone menu's focus management. */
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileNavRef = useRef<HTMLElement>(null);

  /* Mission 12 improvement 5: the phone menu. */
  const [menuOpen, setMenuOpen] = useState(false);

  /* Mission 12 improvement 16: the scroll-fill sentence. Each word
     fills from 0.30 to full ink as the line travels through the
     viewport; progress clamps at 1, so the sentence stands fully
     filled once scrolled past. */
  const fillWords = 'A customer writes. Chatsuki answers. The table is booked. The lead is saved.'.split(' ');
  const fillRef = useRef<HTMLParagraphElement>(null);
  const [fillProgress, setFillProgress] = useState(0);

  const submitDemoQuestion = (rawQuestion: string) => {
    const question = rawQuestion.trim();
    /* GT-352 (NA2): a second submit while one answer is in flight
       is ignored, the same guard the widget's sendText carries. */
    if (!question || demoInFlightRef.current) return;
    demoInFlightRef.current = true;
    setDemoSending(true);
    setDemoTyping(true);
    /* GT-352 (S-351-02, A-351-03): the demo answers in demo
       context, so its own scripted questions get the café answers
       instead of the fallback. */
    const answer = answerDemoQuestion(question, language);
    const id = demoExchangeId.current + 1;
    demoExchangeId.current = id;
    setDemoExchanges((prev) => [...prev, { id, question, answer: '' }]);
    setDemoInput('');
    window.setTimeout(() => {
      setDemoExchanges((prev) =>
        prev.map((exchange) =>
          exchange.id === id ? { ...exchange, answer } : exchange,
        ),
      );
      setDemoTyping(false);
      setDemoSending(false);
      demoInFlightRef.current = false;
      /* GT-352 (NA3): the new answer lands below the fold with the
         keyboard open, so bring it into view once it renders. */
      window.requestAnimationFrame(() => {
        const frame = demoFrameRef.current;
        const lastRow = frame?.querySelector('.chat-row:last-of-type');
        if (lastRow) lastRow.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });
    }, 1800);
  };

  const handleDemoSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    submitDemoQuestion(demoInput);
  };
  /* GT-277: the Motion toggle is removed by owner order and the
     presentation is pinned to Calm. The calm class drives the
     existing still presentation (static hero exchange, no mascot
     float, no typing loop, instant reveals); every animation rule
     stays in still-space.css, so restoring motion later is a
     one-line change back to the reduced-motion default. */
  const calm = true;

  // Section and chat reveal, plus the mascot off-screen pause: the same
  // observer behavior as Egris's script, driven from React refs.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    /* GT-304: the reveal is progressive enhancement. The clipped and
       hidden initial states in still-space.css apply only under
       .reveal-armed, added here, and only when the observer exists.
       Without IntersectionObserver nothing is armed and every heading
       and chat row simply stands visible. */
    if (typeof IntersectionObserver === 'undefined') return;
    root.classList.add('reveal-armed');
    const revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('in-view');
          if (entry.target.classList.contains('chat-frame')) {
            const frame = entry.target;
            window.setTimeout(() => {
              const lastRow = frame.querySelector('.chat-row:last-of-type');
              if (lastRow) lastRow.classList.add('typed');
            }, 1800);
          }
          revealObserver.unobserve(entry.target);
        });
      },
      { threshold: 0.15 },
    );
    root
      .querySelectorAll('section, .chat-frame')
      .forEach((el) => revealObserver.observe(el));

    const mascot = root.querySelector<HTMLElement>('.mascot');
    const mascotShadow = root.querySelector<HTMLElement>('.mascot-shadow');
    const mascotWrap = root.querySelector('.mascot-wrap');
    let mascotObserver: IntersectionObserver | null = null;
    if (mascotWrap) {
      mascotObserver = new IntersectionObserver((entries) => {
        const paused = !entries[0].isIntersecting;
        if (mascot) mascot.style.animationPlayState = paused ? 'paused' : 'running';
        if (mascotShadow) {
          mascotShadow.style.animationPlayState = paused ? 'paused' : 'running';
        }
      });
      mascotObserver.observe(mascotWrap);
    }
    return () => {
      revealObserver.disconnect();
      if (mascotObserver) mascotObserver.disconnect();
      root.classList.remove('reveal-armed');
    };
  }, []);

  // Mission 12 improvement 16: the scroll-fill sentence tracks its
  // own scroll progress. A reveal observer would only show the line
  // whole, so this listens to scroll instead, throttled through
  // requestAnimationFrame; the fill is scroll-driven, never timed.
  useEffect(() => {
    const el = fillRef.current;
    if (!el) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      const progress = (vh * 0.85 - rect.top) / (vh * 0.65);
      setFillProgress(Math.min(1, Math.max(0, progress)));
    };
    const schedule = () => {
      if (!raf) raf = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  /* GT-352 (A-351-12): restore a demo question submitted before
     hydration. The snapshot form GETs to /#demo with ?q=, so on
     mount a q parameter means the visitor already asked: answer
     it and drop the parameter from the URL. Runs once. */
  const restoredPreHydrationQuestion = useRef(false);
  useEffect(() => {
    if (restoredPreHydrationQuestion.current) return;
    restoredPreHydrationQuestion.current = true;
    if (typeof window === 'undefined') return;
    const question = readPreHydrationDemoQuestion(window.location.search);
    if (!question) return;
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('q');
      window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // Keep the question even if the URL cannot be cleaned.
    }
    submitDemoQuestion(question);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* GT-352 (NA9): the phone menu closes on Escape, on a tap
     outside the header, and on scroll. Opening moves focus to the
     first menu link, and Escape returns focus to the Menu button.
     The open state is announced through the status line in the
     header. */
  useEffect(() => {
    if (!menuOpen) return;
    mobileNavRef.current?.querySelector('a')?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      menuButtonRef.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      const header = rootRef.current?.querySelector('header.nav');
      const target = event.target as Node | null;
      if (header && target && !header.contains(target)) setMenuOpen(false);
    };
    const onScroll = () => setMenuOpen(false);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll);
    };
  }, [menuOpen]);

  return (
    <div ref={rootRef} className={calm ? 'ss calm chatsuki-view-enter' : 'ss chatsuki-view-enter'}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="nav">
        <div className="wrap nav-inner">
          <a className="wordmark" href="#top" aria-label="Chatsuki" onClick={() => setMenuOpen(false)}>
            <span className="brand-icon-wrap">
              {/* GT-335 F-11: the header tile renders the 96 px WebP
                  variant; the 192 px file stays for the footer seal
                  and touch contexts. */}
              <img
                src={brandIconSrc}
                alt=""
                width={96}
                height={96}
                className="brand-icon-img"
              />
            </span>
            <span className="wordmark-text">
              Chatsuki<span className="dot">.</span>
            </span>
          </a>
          <nav className="nav-links" aria-label="Primary">
            <a href="#how" onClick={closeChatSheet}>
              <Compass size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>{t.navHow}</span>
            </a>
            <a href="#demo" onClick={closeChatSheet}>
              <Monitor size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>{t.navDemo}</span>
            </a>
            <a href="#preview" onClick={closeChatSheet}>
              <Layers size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>{t.navPreview}</span>
            </a>
            <a href="#pricing" onClick={closeChatSheet}>
              <Tag size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>{t.navPricing}</span>
            </a>
            <a href="#faq" onClick={closeChatSheet}>
              <MessageCircleQuestion size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>{t.navFaq}</span>
            </a>
          </nav>
          <div className="nav-toggles">
            {/* GT-277: the EN | TL toggle is removed by owner
                order. The language state and dictionaries stay in
                App and src/i18n, so the toggle can be restored
                without touching the copy machinery. */}
            {/* GT-277: the Motion pill is removed with the toggle
                above; the presentation is pinned to Calm (see the
                calm constant), so there is nothing left to switch. */}
            {/* GT-277: Log in stays in the bar at every width
                (owner order); on phones it shares the single row
                with the brand tile and the demo CTA. */}
            {/* Mission 12 improvement 5: the phone menu button, before
                the Log in pill. Visible only at 640px and below. */}
            <button
              ref={menuButtonRef}
              className="toggle-btn utility-pill nav-menu-btn"
              type="button"
              aria-expanded={menuOpen}
              aria-controls="mobile-nav"
              onClick={() => setMenuOpen((open) => !open)}
            >
              Menu
            </button>
            <button
              className="toggle-btn utility-pill pill-login"
              type="button"
              onClick={() => onStartPilot()}
            >
              {loginLabel === 'Log in' || loginLabel === 'Mag-log in' ? (
                <User
                  size={13.5}
                  strokeWidth={1.75}
                  className="pill-icon"
                  aria-hidden="true"
                />
              ) : (
                <Store
                  size={13.5}
                  strokeWidth={1.75}
                  className="pill-icon"
                  aria-hidden="true"
                />
              )}
              <span className="pill-text">{loginLabel}</span>
            </button>
            <span className="nav-divider" aria-hidden="true" />
            {/* GT-352 (A-351-01): "See the demo" closes the open
                phone menu like the menu links do, and tells the chat
                widget to close (event name agreed with the widget
                worker), so the tap scrolls to a demo the visitor
                can actually see instead of scrolling behind the
                open chat sheet. */}
            <a
              className="btn btn-solid nav-cta-btn"
              href="#demo"
              onClick={() => {
                setMenuOpen(false);
                closeChatSheet();
              }}
            >
              <span>{t.navCta}</span>
              <ArrowRight
                size={14}
                strokeWidth={2}
                className="nav-cta-arrow"
                aria-hidden="true"
              />
            </a>
          </div>
          {/* Mission 12 improvement 5: the phone menu, directly under
              the nav bar. Tapping any link closes it. */}
          <nav ref={mobileNavRef} id="mobile-nav" className="mobile-nav wrap" aria-label="Sections" hidden={!menuOpen}>
            <a href="#how" onClick={() => { setMenuOpen(false); closeChatSheet(); }}>
              {t.navHow}
            </a>
            <a href="#demo" onClick={() => { setMenuOpen(false); closeChatSheet(); }}>
              {t.navDemo}
            </a>
            <a href="#preview" onClick={() => { setMenuOpen(false); closeChatSheet(); }}>
              {t.navPreview}
            </a>
            <a href="#pricing" onClick={() => { setMenuOpen(false); closeChatSheet(); }}>
              {t.navPricing}
            </a>
            <a href="#faq" onClick={() => { setMenuOpen(false); closeChatSheet(); }}>
              {t.navFaq}
            </a>
          </nav>
          {/* GT-352 (NA9): the menu state, announced to screen
              readers when it opens or closes. */}
          <span className="sr-only" role="status">
            {menuOpen ? 'Menu open' : 'Menu closed'}
          </span>
        </div>
      </header>

      <main id="main">
        <section id="hero" aria-labelledby="hero-title">
          <div className="wrap hero">
            <div className="hero-copy">
              <p className="eyebrow">{t.heroEyebrow}</p>
              <p className="statement">{t.heroStatement}</p>
              {/* GT-275: the red accent rule that sat here is removed
                  (owner's decorative-line ban). */}
              <h1 id="hero-title">{t.heroH1}</h1>
              <p className="hero-sub">{t.heroSub}</p>
              <div className="hero-cta">
                <a className="btn btn-solid" href="#demo" onClick={closeChatSheet}>
                  {t.heroCta1}
                </a>
                <a className="btn btn-outline" href="#pricing">
                  {t.heroCta2}
                </a>
              </div>
              {/* GT-352 (improvement 13): the price line above
                  (Pilot, P5,500 one-time, no monthly fee) plus a
                  start anchor scrolling to pricing. It opens
                  pricing, not checkout: no payment is promised. */}
              <a className="hero-start" href="#pricing" onClick={closeChatSheet}>
                {t.heroStart}
              </a>
            </div>
            <div className="hero-side">
              <div className="mascot-wrap" aria-hidden="true">
                <div className="mascot">
                  {/* GT-275: the official cat badge replaces the
                      hand-drawn mascot SVG, same .mascot box.
                      GT-335 F-11: the mascot renders the 96 px WebP
                      variant, matching its 46 px display size. */}
                  <img
                    src={brandIconSrc}
                    alt=""
                    width={96}
                    height={96}
                    className="mascot-img"
                  />
                </div>
                <div className="mascot-shadow" />
              </div>
              <div className="hero-desk" role="group" aria-label="Demo exchange: a customer asks the hours, and Chatsuki answers">
                <p className="hero-desk-label">
                  <span>{t.chatHead}</span>
                  <span className="hero-desk-tag">{t.demoTag}</span>
                </p>
                <p className="hero-desk-q">{t.bubble1}</p>
                <p className="typing hero-typing">
                  <span />
                  <span />
                  <span />
                </p>
                <p className="hero-desk-a">{t.bubble2}</p>
              </div>
            </div>
            {/* GT-342 L-01: the gloss, pilot note, and cite live in
                their own notes block AFTER the desk card in the DOM,
                so screen readers meet the desk card before the notes
                and phones need no display:contents or order rules to
                show the card above them. Desktop keeps the grid: the
                notes sit in column 1 under the copy (see
                still-space.css .hero-notes). */}
            <div className="hero-notes">
              <p className="hero-gloss">{t.heroGloss}</p>
              <p className="hero-note">
                {t.heroNoteA} <span className="price">{formatPeso(PILOT_PRICE_PHP)}</span> {t.heroNoteB}
              </p>
              <p className="hero-note hero-cite">{t.heroCite}</p>
            </div>
            <div className="vertical-col" aria-hidden="true">
              CHATSUKI
            </div>
          </div>
        </section>

        <section id="how" aria-labelledby="how-title">
          <div className="wrap">
            <p className="secnum">
              01 · <span className="sec-label">{t.secLabel1}</span>
            </p>
            <h2 id="how-title">{t.howHead}</h2>
            <p className="sec-sub">{t.howSub}</p>
            <div className="steps">
              <div className="step">
                <p className="num">01</p>
                <h3>{t.step1Title}</h3>
                <p>{t.step1b}</p>
              </div>
              <div className="step">
                <p className="num">02</p>
                <h3>{t.step2Title}</h3>
                <p>{t.step2b}</p>
              </div>
              <div className="step">
                <p className="num">03</p>
                <h3>{t.step3Title}</h3>
                <p>{t.step3b}</p>
              </div>
            </div>
          </div>
        </section>

        {/* Mission 12 improvement 16: the scroll-fill sentence. */}
        <div className="scroll-fill">
          <p ref={fillRef}>
            {fillWords.map((word, index) => (
              <span
                key={index}
                style={{
                  opacity:
                    0.3 +
                    0.7 *
                      Math.min(
                        1,
                        Math.max(0, fillProgress * fillWords.length - index),
                      ),
                }}
              >
                {word}
                {index < fillWords.length - 1 ? ' ' : ''}
              </span>
            ))}
          </p>
        </div>

        <section id="demo" aria-labelledby="demo-title">
          <div className="wrap">
            <p className="secnum">
              02 · <span className="sec-label">{t.secLabel2}</span>
            </p>
            <h2 id="demo-title">{t.demoHead}</h2>
            <p className="sec-sub">{t.demoSub}</p>
            {/* GT-352 (improvement 14): Kape Kalma's hours as a
                line under the demo head, grounded in bubble 2. */}
            <p className="demo-hours">{t.demoHours}</p>
            {/* GT-352 (A16): the same desk is not café-only. The
                business types are the ones siteBot already lists
                (salons, clinics, pickleball); no new example
                exchange is invented here. */}
            <p className="demo-types">{t.demoTypes}</p>
            {/* GT-335 F-08: the demo answer is announced. The demo
                exchanges land inside this frame, so aria-live polite
                on the frame announces a submitted answer when it
                arrives, matching the widget messages region. */}
            <div className="chat-frame" aria-live="polite" ref={demoFrameRef}>
              <p className="chat-head">{t.chatHead}</p>
              <div className="chat-row customer">
                <p className="who">{t.whoCustomer}</p>
                <div className="bubble">{t.bubble1}</div>
              </div>
              <div className="chat-row chatsuki">
                <p className="who">{t.whoChatsuki}</p>
                <div className="bubble">{t.bubble2}</div>
              </div>
              <div className="chat-row customer">
                <p className="who">{t.whoCustomer}</p>
                <div className="bubble">{t.bubble3}</div>
              </div>
              <div className="chat-row chatsuki">
                <p className="who">{t.whoChatsuki}</p>
                <div className="bubble">{t.bubble4}</div>
              </div>
              <div className="chat-row customer">
                <p className="who">{t.whoCustomer}</p>
                <div className="bubble">{t.bubble5}</div>
              </div>
              <div className="chat-row chatsuki">
                <p className="who">{t.whoChatsuki}</p>
                <p className="typing" aria-hidden="true">
                  <span />
                  <span />
                  <span />
                </p>
                <div className="bubble">{t.bubble6}</div>
              </div>
              {demoExchanges.map((exchange) => (
                <Fragment key={exchange.id}>
                  <div className="chat-row customer typed">
                    <p className="who">{t.whoCustomer}</p>
                    <div className="bubble">{exchange.question}</div>
                  </div>
                  {exchange.answer ? (
                    <div className="chat-row chatsuki typed">
                      <p className="who">{t.whoChatsuki}</p>
                      <div className="bubble">{exchange.answer}</div>
                    </div>
                  ) : null}
                </Fragment>
              ))}
              {/* GT-352 (improvement 17): the typing indicator
                  during the 1800 ms typed-answer wait. It carries
                  its own class, not .typing, so the calm pin that
                  hides the scripted typing dots does not hide this
                  functional wait signal. */}
              {demoTyping ? (
                <div className="chat-row chatsuki typed">
                  <p className="who">{t.whoChatsuki}</p>
                  <p className="demo-typing" role="status" aria-label="Chatsuki is typing">
                    <span />
                    <span />
                    <span />
                  </p>
                </div>
              ) : null}
              {/* GT-352 (improvement 7): tappable example questions
                  above the composer. Each one is a question the
                  demo answers: the hours question from the
                  scripted exchange, and two Chatsuki questions
                  from the answer sheet. */}
              <div className="demo-examples" aria-label="Example questions">
                {DEMO_EXAMPLE_QUESTIONS.map((example) => (
                  <button
                    key={example}
                    type="button"
                    className="demo-example"
                    onClick={() => submitDemoQuestion(example)}
                  >
                    {example}
                  </button>
                ))}
              </div>
              {/* GT-352 (A-351-12): the form carries a working
                  action and method, so a submit before hydration
                  GETs to /#demo with the question in `q` instead
                  of reloading to a blank page and losing it; the
                  mount effect answers it. After hydration
                  handleDemoSubmit prevents the default submit. */}
              <form className="chat-composer" action="/#demo" method="get" onSubmit={handleDemoSubmit}>
                <input
                  type="text"
                  name="q"
                  enterKeyHint="send"
                  value={demoInput}
                  onChange={(event) => setDemoInput(event.target.value)}
                  placeholder={t.demoPlaceholder}
                  aria-label="Ask the demo desk a question"
                />
                <button className="btn btn-solid" type="submit" disabled={demoSending}>
                  {t.demoSend}
                </button>
              </form>
              <p className="chat-caption">{t.chatCaption}</p>
            </div>
            <p className="lead-note">{t.leadNote}</p>
            <p className="privacy-line">{t.privacyLine}</p>
            <div className="demo-cta">
              <a className="btn btn-solid" href="#pricing">
                {t.demoCta}
              </a>
            </div>
          </div>
        </section>

        {/* GT-346: the salvaged 3D layered workspace preview, as its
            own section between the demo and pricing. Pricing and FAQ
            renumber 03 to 04 and 04 to 05. */}
        <WorkspacePreview />

        <section id="pricing" aria-labelledby="pricing-title">
          <div className="wrap">
            <p className="secnum">
              04 · <span className="sec-label">{t.secLabel3}</span>
            </p>
            <h2 id="pricing-title">{t.pricingHead}</h2>
            <p className="sec-sub">{t.pricingSub}</p>
            <p className="pricing-define">{t.pricingDefine}</p>
            <div className="cards">
              <div className="card featured">
                <h3>Pilot</h3>
                <span className="hero-desk-tag">Start here</span>
                <p className="price-figure">{formatPeso(PILOT_PRICE_PHP)}</p>
                <p className="price-kind">one-time</p>
                {/* GT-352 (improvement 6): the split on the Pilot
                    card itself, so the Deposit card stops reading
                    as a third plan. */}
                <p className="price-split">{t.pilotSplit}</p>
                <p>{t.storyPilot}</p>
                <p>{t.priceDesc1}</p>
                <h4 className="price-list-label">{t.whatYouGet}</h4>
                <ul className="price-list">
                  <li>{t.pilotGet1}</li>
                  <li>{t.pilotGet2}</li>
                  <li>{t.pilotGet3}</li>
                  <li>{t.pilotGet4}</li>
                  <li>{t.pilotGet5}</li>
                </ul>
                <button className="btn btn-solid" type="button" onClick={() => onStartPilot('pilot')}>
                  {t.priceCta1}
                </button>
              </div>
              <div className="card">
                <h3>Deposit</h3>
                <p className="price-figure">{formatPeso(PILOT_DEPOSIT_PHP)}</p>
                <p className="price-kind">deposit</p>
                <p>{t.storyDeposit}</p>
                <p>{t.priceDesc2}</p>
                {/* GT-352 (A7): the arithmetic stated in one line.
                    The two P2,750 addends were already on the card;
                    the P5,500 total never was. */}
                <p className="price-sum">{t.depositSum}</p>
                <button className="btn btn-outline" type="button" onClick={() => onStartPilot('deposit')}>
                  {t.priceCta2}
                </button>
              </div>
              <div className="card">
                <h3>Regular setup</h3>
                <p className="price-figure">{formatPeso(REGULAR_PRICE_PHP)}</p>
                <p className="price-kind">one-time</p>
                <p>{t.storyRegular}</p>
                <p>{t.priceDesc3}</p>
                {/* GT-352 (A10): the Regular card gets the same
                    "What you get" list as the Pilot card. Nothing
                    here is invented: the setup is the same as the
                    pilot, and the free web desk is FAQ A4. The Agent
                    API is deliberately not listed: per the GT-328
                    pin, the owner has not decided whether it is
                    included in a setup price or an add-on. */}
                <h4 className="price-list-label">{t.whatYouGet}</h4>
                <ul className="price-list">
                  <li>{t.pilotGet1}</li>
                  <li>{t.pilotGet2}</li>
                  <li>{t.pilotGet3}</li>
                  <li>{t.pilotGet4}</li>
                  <li>{t.pilotGet5}</li>
                </ul>
                <button className="btn btn-outline" type="button" onClick={() => onStartPilot('regular')}>
                  {t.priceCta3}
                </button>
              </div>
            </div>
            {/* GT-352 (A11): the buttons open sign-in, not
                checkout, and the page takes no payment. Said once
                under the cards so no button promises a payment it
                cannot take. */}
            <p className="pricing-signin-note">{t.pricingSigninNote}</p>
            {/* GT-352 (improvement 10): what happens after
                starting, grounded in siteBot's process answer and
                the hero cite. */}
            <div className="after-start">
              <h3>{t.afterStartHead}</h3>
              <ul>
                <li>{t.afterStart1}</li>
                <li>{t.afterStart2}</li>
                <li>{t.afterStart3}</li>
              </ul>
            </div>
          </div>
        </section>

        <section id="faq" aria-labelledby="faq-title">
          <div className="wrap">
            <p className="secnum">
              05 · <span className="sec-label">{t.secLabel4}</span>
            </p>
            <h2 id="faq-title">{t.faqHead}</h2>
            <p className="sec-sub">{t.faqSub}</p>
            <div className="faq-list">
              <details className="faq-item" id="faq-what" open>
                <summary>
                  <h3>{t.faqQ1}</h3>
                </summary>
                <p>{t.faqA1}</p>
              </details>
              <details className="faq-item" id="faq-cost">
                <summary>
                  <h3>{t.faqQ2}</h3>
                </summary>
                <p>{t.faqA2}</p>
              </details>
              <details className="faq-item" id="faq-start">
                <summary>
                  <h3>{t.faqQ3}</h3>
                </summary>
                <p>{t.faqA3}</p>
              </details>
              <details className="faq-item" id="faq-desk">
                <summary>
                  <h3>{t.faqQ4}</h3>
                </summary>
                <p>{t.faqA4}</p>
              </details>
              <details className="faq-item" id="faq-payments">
                <summary>
                  <h3>{t.faqQ5}</h3>
                </summary>
                <p>{renderFaqAnswerWithEmail(t.faqA5)}</p>
              </details>
              <details className="faq-item" id="faq-support">
                <summary>
                  <h3>{t.faqQ6}</h3>
                </summary>
                <p>{renderFaqAnswerWithEmail(t.faqA6)}</p>
              </details>
            </div>
          </div>
        </section>
      </main>

      <footer>
        <div className="wrap">
          <div className="foot-top">
            <div className="foot-brand">
              {/* GT-274: the footer seal carries the decided cat
                  badge. GT-335 F-11: the seal keeps the 192 px file;
                  only the header and mascot slots move to the 96 px
                  WebP variant. */}
              <div className="seal-mark" aria-hidden="true">
                <img
                  src="/brand/icon-192.png?v=614599a3"
                  alt=""
                  width={192}
                  height={192}
                  className="seal-mark-img"
                />
              </div>
              <a className="wordmark" href="#top">
                <span>
                  Chatsuki<span className="dot">.</span>
                </span>
              </a>
              <p>{t.footBrand}</p>
            </div>
            <div className="foot-links">
              <div>
                <h4>{t.footProduct}</h4>
                <a href="#how">{t.navHow}</a>
                <a href="#demo">{t.navDemo}</a>
                <a href="#preview">{t.navPreview}</a>
                <a href="#pricing">{t.navPricing}</a>
                <a href="#pricing">{t.footStartPilot}</a>
                {/* GT-328: the Developers page is a real path route
                    (public/developers.html), so this is a plain
                    anchor, not a section link. */}
                <a href="/developers">{t.footDevelopers}</a>
              </div>
              {/* GT-295: the Support column completes the footer
                  link groups (product, support, legal). The FAQ
                  anchor resolves to the landing FAQ section and the
                  email is the site's established support address,
                  the same one the FAQ answers and legal copy use. */}
              <div>
                <h4>{t.footSupport}</h4>
                <a href="#faq">{t.footFaq}</a>
                <a href="mailto:epimetheus.support@gmail.com">
                  {t.footEmail}
                </a>
              </div>
              {/* GT-277: the footer language column is removed
                  with the header toggle (owner order). */}
              <div>
                <h4>{t.footLegal}</h4>
                {/* GT-332: Privacy and Terms are real pages now
                    (public/privacy.html, public/terms.html), so the
                    footer entries are plain links. The legal modal
                    stays mounted as a fallback surface. */}
                <a href="/privacy">{privacyLabel}</a>
                <a href="/terms">{termsLabel}</a>
              </div>
            </div>
          </div>
          {/* Mission 12 improvement 3: the closing frame, seal plus
              wordmark, settling the page the way the header opens it. */}
          <div className="foot-close">
            <img
              src="/brand/icon-192.png?v=614599a3"
              alt=""
              width={192}
              height={192}
              className="foot-close-seal"
            />
            <span className="foot-close-wordmark">
              Chatsuki<span className="dot">.</span>
            </span>
          </div>
          <div className="foot-signoff">
            <p>{t.footSignoff}</p>
            {/* GT-352 (A-351-21): the signoff is a real control now,
                not a paragraph pointing at a button a section away. */}
            <a className="btn btn-solid foot-start-btn" href="#pricing">
              {t.footStart}
            </a>
            <a className="foot-top-link" href="#top">Back to top</a>
          </div>
          {/* GT-277: the owner credit line is removed by owner order. */}
        </div>
      </footer>
    </div>
  );
}

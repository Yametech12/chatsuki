import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Compass,
  Globe,
  Monitor,
  Store,
  Tag,
  User,
  Zap,
} from 'lucide-react';
import type { LoginPlan, SiteLanguage } from '../i18n/copy';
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

const strings: Record<SiteLanguage, Record<string, string>> = {
  en: {
    navHow: 'How it works', navDemo: 'Demo', navPricing: 'Pricing', navCta: 'Try the demo',
    heroStatement: 'For cafés, salons, clinics, and shops on Messenger.',
    heroEyebrow: 'Messenger front desk for Philippine local businesses',
    heroGloss: 'Answers in seconds, books the table, saves the lead.',
    heroNoteA: 'Pilot:', heroNoteB: 'one-time. No monthly fee.',
    motionLabel: 'Motion:', motionFull: 'Full', motionCalm: 'Calm',
    secLabel1: 'Three steps', secLabel2: 'Live demo', secLabel3: 'One-time',
    footSignoff: 'Start with the pilot. One Page, one setup, paid once.',
    footProduct: 'Product', footLanguage: 'Language', footLegal: 'Legal',
    footBrand: 'A Messenger front desk for Philippine local businesses.',
    heroH1: 'Every Messenger message, answered.',
    heroSub: 'Chatsuki answers your customers on Messenger in English or Tagalog, books their table or order, and saves their name and details to your dashboard, while you run your business.',
    heroCta1: 'Try the demo', heroCta2: 'See pricing',
    demoCta: 'Get Chatsuki now',
    howHead: 'How it works',
    howSub: 'Your customer stays on Messenger. Nothing new to install, nothing new to learn.',
    step1Title: 'Connect', step1b: 'Link your Page. Chatsuki starts answering on Messenger the same day.',
    step2Title: 'Answer', step2b: "Hours, prices, and bookings, in English or Tagalog. It asks for the customer's name, party size, and booking time.",
    step3Title: 'Save the lead', step3b: 'Name, order, and booking, ready for you to follow up the same day.',
    demoHead: 'Try the demo',
    demoSub: 'This is a scripted demo chat with Chatsuki, using our fictional demo café, Kape Kalma. A customer asks the hours, books a table, and Chatsuki saves the lead.',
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
    leadNote: 'Lead captured: Ana Santos, table for two, tomorrow 6pm. Ready in your dashboard.',
    pricingHead: 'Pricing',
    pricingSub: 'Pay once. No monthly fee. Pick where to start.',
    priceDesc1: 'Page connected, hours, prices, and bookings loaded, dashboard ready, at the pilot price.',
    priceDesc2: 'Pay the deposit now to hold your pilot slot. The remaining ₱2,750 is due only at the live walkthrough, once you have seen the bot replying on your Page.',
    priceDesc3: 'The same setup as the pilot, at the regular price: Page connected, hours, prices, and bookings loaded, dashboard ready, paid once in full.',
    priceCta1: 'Start with the pilot', priceCta2: 'Reserve my slot', priceCta3: 'Book regular setup',
  },
  tl: {
    navHow: 'Paano ito gumagana', navDemo: 'Demo', navPricing: 'Presyo', navCta: 'Subukan ang demo',
    heroStatement: 'Para sa café, salon, klinika, at tindahan sa Messenger.',
    heroEyebrow: 'Front desk sa Messenger para sa mga lokal na negosyo sa Pilipinas',
    heroGloss: 'Sumasagot agad, nagbu-book ng mesa, nagse-save ng lead.',
    heroNoteA: 'Pilot:', heroNoteB: 'isang beses lang. Walang buwanang bayad.',
    motionLabel: 'Galaw:', motionFull: 'Buo', motionCalm: 'Kalmado',
    secLabel1: 'Tatlong hakbang', secLabel2: 'Live demo', secLabel3: 'Isang beses lang',
    footSignoff: 'Simulan na ang pilot. Isang Page, isang setup, bayad nang isang beses.',
    footProduct: 'Produkto', footLanguage: 'Wika', footLegal: 'Legal',
    footBrand: 'Front desk sa Messenger para sa mga lokal na negosyo sa Pilipinas.',
    heroH1: 'Bawat mensahe sa Messenger, sinasagot.',
    heroSub: 'Sinasagot ni Chatsuki ang mga customer mo sa Messenger sa English o Tagalog, nagbu-book ng mesa o order nila, at sine-save ang pangalan at detalye nila sa dashboard mo, habang pinapatakbo mo ang negosyo mo.',
    heroCta1: 'Subukan ang demo', heroCta2: 'Tingnan ang presyo',
    demoCta: 'Kunin na si Chatsuki',
    howHead: 'Paano ito gumagana',
    howSub: 'Mananatili ang customer mo sa Messenger. Walang bagong app na i-install, walang bagong aaralin.',
    step1Title: 'I-connect', step1b: 'I-link ang Page mo. Magsisimulang sumagot si Chatsuki sa Messenger sa araw ding iyon.',
    step2Title: 'Sumagot', step2b: 'Oras, presyo, at booking, sa English o Tagalog. Hihingin niya ang pangalan ng customer, bilang ng tao, at oras ng booking.',
    step3Title: 'I-save ang lead', step3b: 'Pangalan, order, at booking, handa nang i-follow up sa araw ding iyon.',
    demoHead: 'Subukan ang demo',
    demoSub: 'Scripted demo chat ito kay Chatsuki, gamit ang fictional demo café naming Kape Kalma. Nagtanong ang customer ng oras, nag-book ng mesa, at sine-save ni Chatsuki ang lead.',
    chatHead: 'Kape Kalma · Messenger',
    demoTag: 'Demo',
    whoCustomer: 'Customer', whoChatsuki: 'Chatsuki',
    bubble1: 'Hi! Anong oras kayo nagbubukas?',
    bubble2: 'Hello! Nagbubukas ang Kape Kalma ng 8 ng umaga at nagsasara ng 9 ng gabi. Gusto mo bang mag-book ng mesa?',
    bubble3: 'Oo, para sa dalawa, bukas ng 6.',
    bubble4: 'Noted. Maaari ko bang makuha ang pangalan mo?',
    bubble5: 'Ana Santos.',
    bubble6: 'Salamat, Ana. Naka-book na ang mesa mo para sa dalawa bukas ng 6. Kita-kits.',
    chatCaption: 'Demo conversation ito. Fictional café si Kape Kalma sa loob ng demo na ito.',
    leadNote: 'Lead na nakuha: Ana Santos, mesa para sa dalawa, bukas 6pm. Nasa dashboard mo na.',
    pricingHead: 'Presyo',
    pricingSub: 'Bayad nang isang beses. Walang buwanang bayad. Piliin kung saan magsisimula.',
    priceDesc1: 'Naka-connect ang Page, naka-load ang oras, presyo, at booking, handa ang dashboard, sa presyong pilot.',
    priceDesc2: 'Bayaran ang deposit ngayon para ma-hold ang pilot slot mo. Ang natitirang ₱2,750 ay babayaran lang sa live walkthrough, kapag nakita mo nang sumasagot ang bot sa Page mo.',
    priceDesc3: 'Parehong setup tulad ng pilot, sa regular na presyo: naka-connect ang Page, naka-load ang oras, presyo, at booking, handa ang dashboard, bayad nang isang beses nang buo.',
    priceCta1: 'Simulan sa pilot', priceCta2: 'I-reserve ang slot ko', priceCta3: 'Mag-book ng regular setup',
  },
};

function CatMark({ size }: { size: number }) {
  const height = Math.round((size * 56) / 64);
  return (
    <svg
      className="cat-mark"
      width={size}
      height={height}
      viewBox="0 0 64 56"
      aria-hidden="true"
    >
      <path className="cat-fill" d="M12 20 L16 4 L28 14 Z" />
      <path className="cat-fill" d="M52 20 L48 4 L36 14 Z" />
      <ellipse className="cat-fill" cx="32" cy="34" rx="21" ry="18" />
      <ellipse className="cat-eye cat-cut" cx="24" cy="32" rx="2.6" ry="3.2" />
      <ellipse className="cat-eye cat-cut" cx="40" cy="32" rx="2.6" ry="3.2" />
      <path className="cat-cut" d="M29.5 40 L34.5 40 L32 43.5 Z" />
    </svg>
  );
}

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
  onLanguageChange,
  onStartPilot,
  loginLabel,
  privacyLabel,
  termsLabel,
  onOpenLegal,
  brandIconSrc,
}: StillSpaceLandingProps) {
  const t = strings[language];
  const rootRef = useRef<HTMLDivElement>(null);
  const [calm, setCalm] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  // Section and chat reveal, plus the mascot off-screen pause: the same
  // observer behavior as Egris's script, driven from React refs.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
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
    };
  }, []);

  return (
    <div ref={rootRef} className={calm ? 'ss calm' : 'ss'}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="nav">
        <div className="wrap nav-inner">
          <a className="wordmark" href="#top">
            <span className="brand-icon-wrap">
              <img
                src={brandIconSrc}
                alt=""
                width={192}
                height={192}
                className="brand-icon-img"
              />
            </span>
            <span>
              Chatsuki<span className="dot">.</span>
            </span>
          </a>
          <nav className="nav-links" aria-label="Primary">
            <a href="#how">
              <Compass size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>{t.navHow}</span>
            </a>
            <a href="#demo">
              <Monitor size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>{t.navDemo}</span>
            </a>
            <a href="#pricing">
              <Tag size={15} strokeWidth={1.75} aria-hidden="true" />
              <span>{t.navPricing}</span>
            </a>
          </nav>
          <div className="nav-toggles">
            <button
              className="toggle-btn utility-pill"
              type="button"
              onClick={() => onLanguageChange(language === 'en' ? 'tl' : 'en')}
              aria-label={
                language === 'en' ? 'Switch to Tagalog' : 'Switch to English'
              }
            >
              <Globe
                size={13.5}
                strokeWidth={1.75}
                className="pill-icon"
                aria-hidden="true"
              />
              <span className="pill-text">
                <span className={language === 'en' ? 'on' : undefined}>EN</span>
                <span className="pill-sep">|</span>
                <span className={language === 'tl' ? 'on' : undefined}>TL</span>
              </span>
            </button>
            <button
              className="toggle-btn utility-pill"
              type="button"
              aria-pressed={calm}
              onClick={() => setCalm((current) => !current)}
            >
              <Zap
                size={13.5}
                strokeWidth={1.75}
                className="pill-icon"
                aria-hidden="true"
              />
              <span className="pill-text">
                {t.motionLabel}{' '}
                <strong>{calm ? t.motionCalm : t.motionFull}</strong>
              </span>
            </button>
            <button
              className="toggle-btn utility-pill"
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
            <a className="btn btn-solid nav-cta-btn" href="#demo">
              <span>{t.navCta}</span>
              <ArrowRight
                size={14}
                strokeWidth={2}
                className="nav-cta-arrow"
                aria-hidden="true"
              />
            </a>
          </div>
        </div>
      </header>

      <main id="main">
        <section id="hero" aria-labelledby="hero-title">
          <div className="wrap hero">
            <div className="hero-copy">
              <p className="eyebrow">{t.heroEyebrow}</p>
              <p className="statement">{t.heroStatement}</p>
              <div className="red-rule" aria-hidden="true" />
              <h1 id="hero-title">{t.heroH1}</h1>
              <p className="hero-sub">{t.heroSub}</p>
              <div className="hero-cta">
                <a className="btn btn-solid" href="#demo">
                  {t.heroCta1}
                </a>
                <a className="btn btn-outline" href="#pricing">
                  {t.heroCta2}
                </a>
              </div>
              <p className="hero-gloss">{t.heroGloss}</p>
              <p className="hero-note">
                {t.heroNoteA} <span className="price">₱5,500</span> {t.heroNoteB}
              </p>
            </div>
            <div className="hero-side">
              <div className="mascot-wrap" aria-hidden="true">
                <div className="mascot">
                  <CatMark size={46} />
                </div>
                <div className="mascot-shadow" />
              </div>
              <div className="hero-desk" aria-hidden="true">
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

        <section id="demo" aria-labelledby="demo-title">
          <div className="wrap">
            <p className="secnum">
              02 · <span className="sec-label">{t.secLabel2}</span>
            </p>
            <h2 id="demo-title">{t.demoHead}</h2>
            <p className="sec-sub">{t.demoSub}</p>
            <div className="chat-frame">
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
              <p className="chat-caption">{t.chatCaption}</p>
            </div>
            <p className="lead-note">{t.leadNote}</p>
            <div className="demo-cta">
              <a className="btn btn-solid" href="#pricing">
                {t.demoCta}
              </a>
            </div>
          </div>
        </section>

        <section id="pricing" aria-labelledby="pricing-title">
          <div className="wrap">
            <p className="secnum">
              03 · <span className="sec-label">{t.secLabel3}</span>
            </p>
            <h2 id="pricing-title">{t.pricingHead}</h2>
            <p className="sec-sub">{t.pricingSub}</p>
            <div className="cards">
              <div className="card featured">
                <h3>Pilot</h3>
                <p className="price-figure">₱5,500</p>
                <p className="price-kind">one-time</p>
                <p>{t.priceDesc1}</p>
                <button className="btn btn-solid" type="button" onClick={() => onStartPilot('pilot')}>
                  {t.priceCta1}
                </button>
              </div>
              <div className="card">
                <h3>Deposit</h3>
                <p className="price-figure">₱2,750</p>
                <p className="price-kind">deposit</p>
                <p>{t.priceDesc2}</p>
                <button className="btn btn-outline" type="button" onClick={() => onStartPilot('deposit')}>
                  {t.priceCta2}
                </button>
              </div>
              <div className="card">
                <h3>Regular setup</h3>
                <p className="price-figure">₱12,000</p>
                <p className="price-kind">one-time</p>
                <p>{t.priceDesc3}</p>
                <button className="btn btn-outline" type="button" onClick={() => onStartPilot('regular')}>
                  {t.priceCta3}
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer>
        <div className="wrap">
          <div className="foot-top">
            <div className="foot-brand">
              {/* GT-274: the footer seal carries the decided cat
                  badge, the same asset as the header brand tile. */}
              <div className="seal-mark" aria-hidden="true">
                <img
                  src={brandIconSrc}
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
                <a href="#pricing">{t.navPricing}</a>
              </div>
              <div>
                <h4>{t.footLanguage}</h4>
                <a
                  href="#top"
                  onClick={(e) => {
                    e.preventDefault();
                    onLanguageChange('en');
                  }}
                >
                  English
                </a>
                <a
                  href="#top"
                  onClick={(e) => {
                    e.preventDefault();
                    onLanguageChange('tl');
                  }}
                >
                  Tagalog
                </a>
              </div>
              <div>
                <h4>{t.footLegal}</h4>
                <a
                  href="#top"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenLegal('privacy');
                  }}
                >
                  {privacyLabel}
                </a>
                <a
                  href="#top"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenLegal('terms');
                  }}
                >
                  {termsLabel}
                </a>
              </div>
            </div>
          </div>
          <div className="foot-signoff">
            <p>{t.footSignoff}</p>
          </div>
          <p className="credit">Made by Mohammad Sidique Ibrahim</p>
        </div>
      </footer>
    </div>
  );
}

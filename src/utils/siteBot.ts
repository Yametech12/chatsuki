import type { SiteLanguage } from '../i18n/copy';
import {
  PILOT_BALANCE_PHP,
  PILOT_DEPOSIT_PHP,
  PILOT_PRICE_PHP,
  REGULAR_PRICE_PHP,
  SUPPORT_EMAIL,
  formatPeso,
} from '../lib/businessFacts';

/*
  GT-233: the in-site front desk's rule-based engine. It is the silent
  fallback for the Gemini-backed /api/chat route: when the API errors,
  times out, or has no key configured, the widget answers from this sheet
  instead of going dead. Same discipline as the product itself and as
  demoBot: the bot only quotes what is written in the sheet. Every figure
  here matches the page exactly (₱5,500 pilot, ₱2,750 deposit, ₱12,000
  regular setup) and anything outside the sheet gets the fallback line,
  never an invented answer.

  GT-306: the figures and the support email are read from
  src/lib/businessFacts.ts, the canonical facts module, so this sheet
  and the page can no longer drift apart.
*/

export type SiteBotTopic =
  | 'what'
  | 'who'
  | 'how'
  | 'prices'
  | 'deposit'
  | 'process'
  | 'contact'
  | 'start'
  | 'cancel'
  | 'fees'
  | 'afterPilot'
  | 'inclusions'
  | 'hours'
  | 'booking'
  | 'cafePrice';

export interface SiteBotAnswer {
  topic: SiteBotTopic | 'fallback';
  text: string;
}

/*
  GT-352 (A-351-04, A-351-05): the inclusions answer. Grounded only
  in facts already on the page: the pilot card list (pilotGet1-5),
  the pricing define line (Regular is the same setup), and the
  regular card line (paid once in full). Nothing is invented: the
  regular setup has no separate list on the page, so the answer
  says plainly that it is the same setup.
*/
const ANSWERS: Record<SiteLanguage, Record<SiteBotTopic | 'fallback', string>> = {
  en: {
    what: 'Chatsuki is a Messenger front desk for Philippine local businesses. It answers customer messages on your Facebook Page in seconds, quotes only the prices written in your own price sheet, collects bookings, and records each confirmed booking in your business dashboard.',
    who: 'Chatsuki is built for cafes, restaurants, salons and barbershops, spas, laundry shops, car wash and detailing, clinics, fitness studios, pet services, and pickleball and sports courts.',
    how: 'Three steps. 1) Customers ask on Messenger: prices, hours, services, and the bot quotes only what is written in your price sheet. 2) The bot collects the booking: full name, mobile number, and preferred date and time. 3) You see it in your business dashboard: bookings and leads land in your bookings register and sales pipeline. Telegram alerts, calendar events, and reminders are not part of the current setup.',
    prices:
      `The pilot setup is ${formatPeso(PILOT_PRICE_PHP)} one time in total: a ${formatPeso(PILOT_DEPOSIT_PHP)} deposit to start, and the remaining ${formatPeso(PILOT_BALANCE_PHP)} is due at the live walkthrough. Regular setup is ${formatPeso(REGULAR_PRICE_PHP)}. Logging in and connecting your accounts is free; you pay only when you confirm your pilot.`,
    deposit:
      `The deposit to start the pilot is ${formatPeso(PILOT_DEPOSIT_PHP)}. You pay it to the account the Chatsuki team confirms with you during setup, and then you record the payment reference number in your dashboard, so the team can match your payment to your order. No payment account is published in my sheet, so please do not send a deposit to any account the team has not confirmed with you.`,
    process:
      `Your part takes about 15 minutes: send your price list and business hours, then sign in with your own accounts. Our part: we load your price list, connect your accounts, and test real bookings on your Page. Then a live walkthrough together: you see the bot answer, and the remaining ${formatPeso(PILOT_BALANCE_PHP)} is due only at that walkthrough.`,
    contact:
      `You can reach us at ${SUPPORT_EMAIL}. Or tap Start a pilot here and I will walk you through booking a setup call.`,
    start:
      'Let us book your setup call. I will ask for four things, the same way Chatsuki collects a booking: your full name, mobile number, business type, and preferred schedule.',
    cancel:
      `Chatsuki has not published a refund or cancellation policy. For payment questions, email ${SUPPORT_EMAIL} and the support team will help you directly. Disconnecting your Facebook Page, Google account, or Telegram is not the same as cancelling.`,
    fees:
      `There is no monthly fee and no subscription. The pilot setup is ${formatPeso(PILOT_PRICE_PHP)} one time in total and the regular setup is ${formatPeso(REGULAR_PRICE_PHP)} one time, so nothing recurs monthly or yearly.`,
    afterPilot:
      `Pricing after the pilot is not published in my sheet, so I cannot quote a rate or a discount for after the pilot. For post-pilot pricing, email ${SUPPORT_EMAIL} and a person will reply.`,
    inclusions:
      `The pilot setup (${formatPeso(PILOT_PRICE_PHP)} one time in total) includes your Facebook Page connected for you, your hours, prices, and bookings loaded, setup done with you in a live walkthrough, your dashboard ready for your leads and bookings, and a free web desk included for browser chats and bookings. Regular setup (${formatPeso(REGULAR_PRICE_PHP)} one time) is the same setup, paid once in full.`,
    hours:
      'Chatsuki has no opening hours published here. During setup you send your own business hours, and the front desk answers your customers from your price sheet. To start, tap Start a pilot and I will walk you through booking a setup call.',
    booking:
      'To book, tap Start a pilot here and I will ask for your full name, mobile number, business type, and preferred schedule for the setup call.',
    cafePrice:
      `The Barista Tasting Set is part of the Kape Kalma demo on this page, not a Chatsuki price: in the demo it is ${formatPeso(1500)} for 2 pax. Chatsuki itself is the Messenger front desk, and the pilot setup is ${formatPeso(PILOT_PRICE_PHP)} one time in total.`,
    fallback:
      `I do not have that in my sheet yet. I can answer about prices, how Chatsuki works, who it is for, and the pilot process. For anything else, email ${SUPPORT_EMAIL} and a person will reply.`,
  },
  tl: {
    what: 'Si Chatsuki ay isang Messenger front desk para sa mga local business sa Pilipinas. Sumasagot ito sa mga message ng customer sa Facebook Page mo sa ilang segundo, kung ano lang ang nakasulat sa sarili mong price sheet ang binabanggit niya, kumokolekta ng booking, at nire-record ang bawat confirmed booking sa business dashboard mo.',
    who: 'Ginawa si Chatsuki para sa mga cafe, restaurant, salon at barbershop, spa, laundry shop, car wash at detailing, clinic, fitness studio, pet services, at pickleball at sports courts.',
    how: 'Tatlong hakbang. 1) Magtatanong ang customer sa Messenger: presyo, oras, serbisyo, at kung ano lang ang nasa price sheet mo ang sasabihin ng bot. 2) Kokolektahin ng bot ang booking: buong pangalan, mobile number, at gustong petsa at oras. 3) Makikita mo ito sa business dashboard mo: ang mga booking at lead ay napupunta sa bookings register at sales pipeline mo. Ang Telegram alerts, calendar events, at reminders ay hindi bahagi ng kasalukuyang setup.',
    prices:
      `${formatPeso(PILOT_PRICE_PHP)} isang beses ang kabuuang pilot setup: ${formatPeso(PILOT_DEPOSIT_PHP)} na deposit para magsimula, at ang natitirang ${formatPeso(PILOT_BALANCE_PHP)} ay babayaran sa live walkthrough. ${formatPeso(REGULAR_PRICE_PHP)} ang regular setup. Libre ang mag-log in at mag-connect ng mga account; magbabayad ka lang kapag kinumpirma mo ang pilot mo.`,
    deposit:
      `Ang deposit para magsimula ang pilot ay ${formatPeso(PILOT_DEPOSIT_PHP)}. Babayaran mo ito sa account na iko-confirm ng Chatsuki team kasama mo sa setup, tapos ire-record mo ang payment reference number sa dashboard mo para ma-match ng team ang bayad sa order mo. Walang payment account na nakalathala sa sheet ko, kaya huwag magpadala ng deposit sa account na hindi kinumpirma ng team sa iyo.`,
    process:
      `Mga 15 minuto ang bahagi mo: ipadala ang price list at business hours mo, tapos mag-sign in gamit ang sarili mong mga account. Bahagi namin: ilalagay namin ang price list mo, ikokonekta ang mga account mo, at ite-test ang totoong booking sa Page mo. Pagkatapos, live walkthrough na magkasama: makikita mong sumagot ang bot, at ang natitirang ${formatPeso(PILOT_BALANCE_PHP)} ay sa walkthrough lang babayaran.`,
    contact:
      `Maaabot mo kami sa ${SUPPORT_EMAIL}. O pindutin ang Simulan ang pilot dito at tutulungan kitang mag-book ng setup call.`,
    start:
      'Mag-book na tayo ng setup call mo. Apat na bagay ang hihingin ko, gaya ng pagkolekta ni Chatsuki ng booking: buong pangalan mo, mobile number, uri ng negosyo, at gustong schedule.',
    cancel:
      `Hindi pa naglalathala si Chatsuki ng patakaran sa refund o pagkansela. Para sa mga tanong tungkol sa bayad, mag-email sa ${SUPPORT_EMAIL} at tutulungan ka ng support team nang direkta. Ang pag-disconnect ng Facebook Page, Google account, o Telegram mo ay hindi katumbas ng pagkansela.`,
    fees:
      `Walang buwanang bayad at walang subscription. Ang pilot setup ay ${formatPeso(PILOT_PRICE_PHP)} isang beses lang sa kabuuan at ang regular setup ay ${formatPeso(REGULAR_PRICE_PHP)} isang beses lang, kaya walang umuulit na buwanan o taunang singil.`,
    afterPilot:
      `Hindi nakalathala sa sheet ko ang presyo pagkatapos ng pilot, kaya hindi ako makakapagbanggit ng rate o diskwento para pagkatapos ng pilot. Para sa presyo pagkatapos ng pilot, mag-email sa ${SUPPORT_EMAIL} at tao ang sasagot.`,
    inclusions:
      `Ang pilot setup (${formatPeso(PILOT_PRICE_PHP)} isang beses sa kabuuan) ay may kasamang Facebook Page na ikokonekta para sa iyo, ang hours, prices, at bookings mo na ilo-load, setup na gagawin kasama mo sa live walkthrough, dashboard na handa para sa leads at bookings mo, at libreng web desk para sa browser chats at bookings. Ang regular setup (${formatPeso(REGULAR_PRICE_PHP)} isang beses) ay parehong setup, bayad nang buo nang isang beses.`,
    hours:
      'Walang nakalathalang oras ng pagbubukas si Chatsuki dito. Sa setup, ipapadala mo ang sarili mong business hours, at sasagot ang front desk sa mga customer mo mula sa price sheet mo. Para magsimula, pindutin ang Start a pilot at tutulungan kitang mag-book ng setup call.',
    booking:
      'Para mag-book, pindutin ang Start a pilot dito at hihingin ko ang buong pangalan mo, mobile number, uri ng negosyo, at gustong schedule para sa setup call.',
    cafePrice:
      `Ang Barista Tasting Set ay bahagi ng Kape Kalma demo sa page na ito, hindi presyo ni Chatsuki: sa demo, ${formatPeso(1500)} ito para sa 2 pax. Si Chatsuki mismo ay ang Messenger front desk, at ${formatPeso(PILOT_PRICE_PHP)} isang beses ang kabuuang pilot setup.`,
    fallback:
      `Wala pa iyan sa sheet ko. Kaya kong sagutin ang tungkol sa presyo, paano gumagana si Chatsuki, para kanino ito, at ang proseso ng pilot. Para sa iba pa, mag-email sa ${SUPPORT_EMAIL} at tao ang sasagot.`,
  },
};

/*
  Keyword matching is bilingual on purpose: a visitor can type Tagalog into
  the English toggle (or the reverse) and still land on the right topic.
  Order is priority. GT-257 Phase 1: cancel and afterPilot come FIRST, so
  "how do I cancel?" lands on the cancellation answer instead of being
  swallowed by the broad "how do" match in the how topic, and "how much
  per month?" lands on the honest not-published answer instead of the
  price list. Then prices, so "how much is the deposit" lands on prices,
  and start last, so "how does booking work" lands on how.
  GT-313: refund questions land on the cancel topic now, whose answer
  leads with the locked line that no refund or cancellation policy is
  published, and monthly or yearly fee and subscription questions land
  on the new fees topic, which answers directly (there is no monthly
  fee; the setups are one-time payments) instead of routing them to
  the not-published answer. afterPilot keeps only post-pilot pricing
  and discount questions.
  GT-352: the inclusions route sits before prices, so "What is
  included in the regular plan?", "What do I get for P5,500?", and
  "Is the web desk free?" land on the inclusions answer instead of
  falling back. The start route sits before how, with "How do I
  start?" phrasings and booking-intent phrases, so "How do I start?"
  lands on the setup-call answer instead of being swallowed by the
  broad "how do" match in how, and "a booking" starts the setup
  call instead of falling back. "How does booking work" still lands
  on how: it names no start phrase. The hours route answers
  opening-hours questions from the sheet (no hours are published;
  business hours are loaded at setup) instead of falling back.
  The cafePrice route catches demo-cafe price questions ("tasting
  set", "coffee price") before prices, so the widget never quotes
  Chatsuki pilot pricing for a cafe item; it answers with the demo
  fact and names it as a demo item.
*/
const KEYWORDS: Array<{ topic: SiteBotTopic; words: string[] }> = [
  {
    topic: 'cancel',
    words: [
      'cancel', 'cancellation', 'kansela', 'pagkansela', 'stop the service',
      'end the service', 'terminate', 'unsubscribe', 'refund', 'money back',
      'ibalik ang bayad',
    ],
  },
  {
    topic: 'fees',
    words: [
      'monthly fee', 'monthly', 'per month', 'subscription', 'subscribe',
      'buwanan', 'yearly fee', 'yearly', 'per year', 'annual', 'taunan',
      'renew', 'renewal',
    ],
  },
  {
    topic: 'afterPilot',
    words: [
      'discount', 'diskwento', 'after the pilot',
      'pagkatapos ng pilot', 'post-pilot',
    ],
  },
  {
    /*
      GT-306: how-to-pay questions land on the grounded deposit
      answer (amount, team-confirmed account, reference recorded in
      the dashboard), not the generic price list. The phrases are
      payment-action phrases on purpose: "how much is the deposit"
      still lands on prices below, because it asks for the amount,
      not the method.
    */
    topic: 'deposit',
    words: [
      'pay the deposit', 'deposit payment', 'pay deposit', 'how do i pay',
      'how can i pay', 'how to pay', 'where do i pay', 'gcash', 'maya',
      'bank transfer', 'payment method', 'paano magbayad',
      'saan magbabayad', 'magbayad ng deposit', 'bayaran ang deposit',
      'bayad sa deposit',
    ],
  },
  {
    topic: 'inclusions',
    words: [
      'what is included', 'included in', 'what do i get', 'what do we get',
      'what does the pilot include', 'what does the regular include',
      'what is the regular plan', 'what is the pilot', 'regular plan',
      'web desk free', 'is the web desk free', 'kasama',
      'ano ang kasama',
    ],
  },
  {
    topic: 'hours',
    words: [
      'what time do you open', 'what time do you close', 'what time',
      'opening hours', 'hours', 'oras',
    ],
  },
  {
    topic: 'cafePrice',
    words: [
      'tasting set', 'barista tasting', 'kape kalma', 'coffee price',
      'how much is the coffee', 'magkano ang kape', 'pastry',
      'lounge table',
    ],
  },
  {
    topic: 'prices',
    words: [
      'price', 'pricing', 'cost', 'how much', 'magkano', 'pila', 'presyo',
      'bayad', 'fee', 'rate', 'deposit', 'deposito',
    ],
  },
  {
    topic: 'start',
    words: [
      'how do i start', 'how to start', 'how do i get started',
      'how can i start', 'how do i begin', 'where do i start',
      'a booking', 'i want a booking', 'make a booking', 'i want to book',
      'can i book', 'start a pilot', 'simulan ang pilot', 'get started',
      'sign up', 'book a setup call', 'book a call', 'setup call',
      'magsimula',
    ],
  },
  {
    /*
      GT-308: notification questions (Telegram alerts, calendar
      events, reminders, sync) land on the how answer, which now
      states plainly that those channels are not part of the current
      setup and that bookings appear in the dashboard. The words sit
      in the how entry, after prices and deposit, so a question that
      names a price or a payment still lands on its own topic first.
    */
    topic: 'how',
    words: [
      'how it works', 'how does', 'how do', 'paano gumagana', 'paano ito',
      'steps', 'hakbang',
      'telegram', 'alert', 'alerts', 'notification', 'notifications',
      'reminder', 'reminders', 'calendar', 'sync',
    ],
  },
  {
    topic: 'who',
    words: [
      'who is it for', 'who can', 'para kanino', 'business type', 'uri ng negosyo',
      'cafe', 'restaurant', 'salon', 'barbershop', 'spa', 'laundry',
      'car wash', 'clinic', 'fitness', 'pet', 'pickleball',
    ],
  },
  {
    topic: 'what',
    words: ['what is chatsuki', 'what is this', 'ano si chatsuki', 'ano ito', 'about'],
  },
  {
    topic: 'process',
    words: [
      'process', 'proseso', 'walkthrough', 'how long', 'gaano katagal',
      'ilang araw', 'timeline',
    ],
  },
  {
    topic: 'contact',
    words: ['contact', 'email', 'reach', 'human', 'totoong tao', 'kausap', 'person'],
  },
];

export function matchTopic(input: string): SiteBotTopic | null {
  const text = input.toLowerCase();
  for (const entry of KEYWORDS) {
    if (entry.words.some((word) => text.includes(word))) {
      return entry.topic;
    }
  }
  return null;
}

/*
  GT-352 (S-351-02, A-351-03): the demo-context matcher. The demo
  composer asks about the fictional cafe Kape Kalma, so hours,
  booking, and cafe-price questions answer from the scripted demo
  exchange, never from Chatsuki pricing. Chatsuki questions fall
  through to the normal matcher below: pricing is returned only
  when the question is actually about Chatsuki or the pilot.
*/
export type SiteBotContext = 'demo' | 'widget';

export type DemoTopic = 'hours' | 'booking' | 'cafePrice';

const DEMO_KEYWORDS: Array<{ topic: DemoTopic; words: string[] }> = [
  {
    topic: 'hours',
    words: [
      'what time do you open', 'what time do you close', 'what time',
      'opening hours', 'hours', 'opening', 'open', 'close', 'closing',
      'oras', 'bukas',
    ],
  },
  {
    topic: 'booking',
    words: [
      'book', 'booking', 'reserve', 'reservation', 'table', 'slot',
      'mag-book', 'magpareserba', 'magpabook',
    ],
  },
  {
    topic: 'cafePrice',
    words: [
      'tasting set', 'coffee', 'kape', 'pastry', 'lounge table', 'menu',
      'magkano',
    ],
  },
];

export function matchDemoTopic(input: string): DemoTopic | null {
  const text = input.toLowerCase();
  for (const entry of DEMO_KEYWORDS) {
    /* GT-352 merge fix: "book a setup call" is a Chatsuki question for
       the siteBot start answer, not a table booking, so the demo
       booking topic must not swallow it. */
    if (entry.topic === 'booking' && text.includes('setup')) continue;
    if (entry.words.some((word) => text.includes(word))) {
      return entry.topic;
    }
  }
  return null;
}

/*
  The demo-context answers, grounded in the scripted exchange in
  StillSpaceLanding.tsx (bubble 2: Kape Kalma opens at 8 in the
  morning and closes at 9 in the evening) and demoBot.ts (the
  three-item price sheet (Barista Tasting Set P1,500, Private
  Lounge Table P1,500, Pastry & Pour-Over Pairing P1,400), the
  name, mobile, and Saturday 3:00 PM booking flow). No hours are
  invented: the demo states only 8 in the morning to 9 in the
  evening.
*/
const DEMO_ANSWERS: Record<SiteLanguage, Record<DemoTopic, string>> = {
  en: {
    hours:
      'Hello! Kape Kalma opens at 8 in the morning and closes at 9 in the evening. Would you like to book a table?',
    booking:
      'To book a table at Kape Kalma, the desk asks for your full name, then your mobile number, then your preferred date and time. In this demo, Marco books the Barista Tasting Set for Saturday at 3:00 PM, and the confirmed booking is saved to the business dashboard.',
    cafePrice:
      `Good evening! Our Barista Tasting Set (2 pax) is ${formatPeso(1500)}, the Private Lounge Table (4 pax) is ${formatPeso(1500)}, and the Pastry & Pour-Over Pairing is ${formatPeso(1400)}. Would you like to book a slot? May I have your full name first?`,
  },
  tl: {
    hours:
      'Hello! Ang Kape Kalma ay bukas mula 8 ng umaga hanggang 9 ng gabi. Gusto mo bang mag-book ng table?',
    booking:
      'Para mag-book ng table sa Kape Kalma, hihingin ng desk ang buong pangalan mo, tapos ang mobile number mo, tapos ang gusto mong petsa at oras. Sa demo na ito, nag-book si Marco ng Barista Tasting Set para sa Sabado, 3:00 PM, at nai-save ang confirmed booking sa business dashboard.',
    cafePrice:
      `Magandang gabi! Ang Barista Tasting Set (2 pax) ay ${formatPeso(1500)}, ang Private Lounge Table (4 pax) ay ${formatPeso(1500)}, at ang Pastry & Pour-Over Pairing ay ${formatPeso(1400)}. Gusto mo bang mag-book? Ano po ang full name mo?`,
  },
};

export function answerQuestion(
  input: string,
  language: SiteLanguage,
  context: SiteBotContext = 'widget',
): SiteBotAnswer {
  if (context === 'demo') {
    const demoTopic = matchDemoTopic(input);
    if (demoTopic) {
      return { topic: demoTopic, text: DEMO_ANSWERS[language][demoTopic] };
    }
  }
  const topic = matchTopic(input);
  if (!topic) {
    return { topic: 'fallback', text: ANSWERS[language].fallback };
  }
  return { topic, text: ANSWERS[language][topic] };
}

/*
  GT-302: the GT-234 answerWithSheet seam is removed. It let the public
  site widget answer price questions from a signed-in owner's own
  business price sheet when the chat API failed, quoting that business's
  items as if they were Chatsuki prices. The site fallback now only ever
  answers through answerQuestion above: the published Chatsuki answers.
*/

/* Lead capture: the product's own flow, mirrored. Name, then mobile, then
   business type, then preferred schedule for the setup call. */

export type LeadStep = 'name' | 'mobile' | 'businessType' | 'schedule';

export const LEAD_STEPS: LeadStep[] = ['name', 'mobile', 'businessType', 'schedule'];

export interface LeadData {
  name?: string;
  mobile?: string;
  businessType?: string;
  schedule?: string;
}

export function normalizeMobile(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '');
  if (digits.startsWith('63') && digits.length === 12) {
    return `0${digits.slice(2)}`;
  }
  return digits;
}

export function isValidMobile(raw: string): boolean {
  return /^09\d{9}$/.test(normalizeMobile(raw));
}

export function leadPrompt(
  step: LeadStep,
  language: SiteLanguage,
  lead: LeadData,
): string {
  const firstName = (lead.name ?? '').split(' ')[0] ?? '';
  if (language === 'tl') {
    switch (step) {
      case 'name':
        return 'Una, ano ang buong pangalan mo?';
      case 'mobile':
        return `Salamat, ${firstName}. Ano ang mobile number mo?`;
      case 'businessType':
        return 'Anong uri ng negosyo ang pinapatakbo mo? Halimbawa: cafe, salon, clinic, laundry, o pickleball court.';
      case 'schedule':
        return 'Huli: anong petsa at oras ang gusto mo para sa setup call?';
    }
  }
  switch (step) {
    case 'name':
      return 'First, what is your full name?';
    case 'mobile':
      return `Thanks, ${firstName}. What is your mobile number?`;
    case 'businessType':
      return 'What type of business do you run? For example: cafe, salon, clinic, laundry, or pickleball court.';
    case 'schedule':
      return 'Last one: what date and time do you prefer for the setup call?';
  }
}

export function leadMobileRetry(language: SiteLanguage): string {
  return language === 'tl'
    ? 'Parang hindi pa kumpleto ang mobile number na iyan. Paki-send sa anyong 0917 555 0148.'
    : 'That does not look like a complete mobile number yet. Please send it in the form 0917 555 0148.';
}

export function leadCancelled(language: SiteLanguage): string {
  return language === 'tl'
    ? 'Walang problema, kinansela na ang sample booking. Magtanong ka lang tungkol kay Chatsuki.'
    : 'No problem, the sample booking is cancelled. Ask me anything about Chatsuki.';
}

/*
  GT-236 (conversion Fix 1): the summary now reports the real delivery
  outcome. 'sent' means the lead row reached the Supabase leads table and
  the copy says so. Anything else keeps the original honest copy: nothing
  was sent, and the support email is the way to reach a person. The
  default is 'not-sent', so a caller that does not attempt delivery can
  never claim a send.
*/
export type LeadDeliveryStatus = 'sent' | 'not-sent';

export function buildLeadSummary(
  lead: LeadData,
  language: SiteLanguage,
  delivery: LeadDeliveryStatus = 'not-sent',
): string {
  const name = lead.name ?? '';
  const businessType = lead.businessType ?? '';
  const schedule = lead.schedule ?? '';
  if (delivery === 'sent') {
    if (language === 'tl') {
      return `Ayos na, ${name}: naipadala na sa Chatsuki team ang request mo para sa setup call para sa iyong ${businessType}, gustong schedule ${schedule}. Magme-message kami sa mobile number mo para kumpirmahin ang eksaktong oras. Kung may iba ka pang gustong itanong, mag-type ka lang dito.`;
    }
    return `All set, ${name}: your setup call request for your ${businessType}, preferred schedule ${schedule}, has been sent to the Chatsuki team. We will message your mobile number to confirm the exact time. If you want to ask anything else in the meantime, just type it here.`;
  }
  if (language === 'tl') {
    return `Naka-book sa sample na ito, ${name}: setup call para sa iyong ${businessType}, gustong schedule ${schedule}. Sa totoong produkto, ang booking na ito ay napupunta sa business dashboard. Sa demo na ito, dito lang sa device mo mananatili ang mga sagot mo; walang naipadala sa amin. Para makausap ang tao, mag-email sa ${SUPPORT_EMAIL}.`;
  }
  return `Booked in this sample, ${name}: setup call for your ${businessType}, preferred schedule ${schedule}. In the real product, this booking lands in the business dashboard. This demo keeps your answers on this device only; nothing was sent to us. To reach a person, email ${SUPPORT_EMAIL}.`;
}

/*
  GT-291 (Part D): setup order intake, offered only after the lead flow
  completes and the lead has been delivered. The visitor picks a plan,
  gives the business name (the one field the lead flow did not collect;
  name, mobile, and business type are reused from the lead), reviews the
  order, and confirms. Declining at any point ends the flow exactly as
  the plain lead path ends today, with no extra copy.

  The order copy lives in EN_COPY (widget.order) and is passed in, so
  the published price phrasing stays in one place. This flow is English
  only, matching the site. No payment method, account number, gateway,
  or payment link is named anywhere in it: how the deposit is collected
  is an owner decision that slots in after the order is recorded.
*/

export type OrderPlan = 'pilot' | 'regular';

export type OrderStep = 'plan' | 'businessName' | 'review';

export interface OrderData {
  plan?: OrderPlan;
  businessName?: string;
}

export type OrderCopy = {
  offer: string;
  pilotLabel: string;
  regularLabel: string;
  declineLabel: string;
  planRetry: string;
  businessNamePrompt: string;
  businessNameRetry: string;
  reviewPilot: string;
  reviewRegular: string;
  confirmLabel: string;
  cancelLabel: string;
  confirmRetry: string;
  sent: string;
  notSent: string;
};

/*
  Parses a typed plan answer. Returns the plan, 'decline' when the
  visitor turns the offer down, or null when the answer names neither,
  so the widget can re-ask instead of guessing.
*/
export function parseOrderChoice(text: string): OrderPlan | 'decline' | null {
  const normalized = text.trim().toLowerCase();
  if (
    normalized === 'no' ||
    normalized === 'no thanks' ||
    normalized === 'not now' ||
    normalized === 'decline' ||
    normalized === 'cancel'
  ) {
    return 'decline';
  }
  if (normalized.includes('pilot')) {
    return 'pilot';
  }
  if (normalized.includes('regular')) {
    return 'regular';
  }
  return null;
}

export function isOrderConfirmation(text: string): boolean {
  const normalized = text.trim().toLowerCase();
  return (
    normalized === 'confirm' ||
    normalized === 'confirm order' ||
    normalized === 'yes' ||
    normalized === 'yes, confirm' ||
    normalized === 'place order' ||
    normalized === 'order'
  );
}

export function isOrderDecline(text: string): boolean {
  return parseOrderChoice(text) === 'decline';
}

export function buildOrderReview(copy: OrderCopy, order: OrderData): string {
  const template = order.plan === 'regular' ? copy.reviewRegular : copy.reviewPilot;
  return template.replace('{businessName}', order.businessName ?? '');
}

/*
  The completion copy follows the real delivery outcome, the same rule
  as buildLeadSummary: 'sent' only when the order row actually reached
  the orders table. The not-sent copy says so plainly and gives the
  support email.
*/
export type OrderDeliveryStatus = 'sent' | 'not-sent';

export function buildOrderOutcome(copy: OrderCopy, delivery: OrderDeliveryStatus): string {
  return delivery === 'sent' ? copy.sent : copy.notSent;
}

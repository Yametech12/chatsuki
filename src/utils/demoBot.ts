import type { SiteLanguage } from '../i18n/copy';

export type BookingStage = 'quote' | 'ask_mobile' | 'ask_schedule' | 'confirmed';

export interface PriceSheetItem {
  id: string;
  name: string;
  price: number;
  editable?: boolean;
}

export interface ChatMessage {
  id: string;
  sender: 'customer' | 'bot';
  text: string;
  timestamp: string;
}

export interface BookingSyncPreview {
  sheetRow: string;
  calendarEvent: string;
  telegramAlert: string;
  reminderCard: string;
}

export interface DemoConversationResult {
  messages: ChatMessage[];
  confirmed: boolean;
  sync: BookingSyncPreview | null;
}

export interface DashboardConnections {
  facebook: boolean;
  google: boolean;
  telegram: boolean;
}

export const DEFAULT_TASTING_PRICE = 1500;

export const INITIAL_PRICE_SHEET: PriceSheetItem[] = [
  {
    id: 'tasting-set',
    name: 'Barista Tasting Set (2 pax)',
    price: DEFAULT_TASTING_PRICE,
    editable: true,
  },
  {
    id: 'lounge-table',
    name: 'Private Lounge Table (4 pax)',
    price: 1800,
  },
  {
    id: 'pastry-pairing',
    name: 'Pastry & Pour-Over Pairing',
    price: 1400,
  },
];

export function formatPhpPrice(amount: number): string {
  const safe = Number.isFinite(amount) && amount >= 0 ? amount : DEFAULT_TASTING_PRICE;
  const hasCentavos = Math.abs(safe % 1) > 0.0001;
  return `₱${safe.toLocaleString('en-US', {
    minimumFractionDigits: hasCentavos ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export const MAX_DEMO_PRICE = 999999;

export type PriceParseResult = { ok: true; value: number } | { ok: false };

/*
  GT-257 Phase 1: real price validation, replacing the old digit-strip
  parser. The old sanitizePriceInput stripped every non-digit, so a
  minus sign vanished (-500 became 500), a decimal point vanished
  (1500.50 became 150050), and 0 or text silently reset the demo to
  ₱1,500. parsePriceInput instead parses an actual number: commas are
  accepted as thousand separators and decimals are real prices
  (1500.50 stays 1500.50). Zero, negative, blank, text, or over-max
  input is invalid; the demo shows a visible error and keeps the last
  valid price instead of silently substituting anything.
*/
export function parsePriceInput(raw: string): PriceParseResult {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false };
  const cleaned = trimmed.replace(/[₱,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return { ok: false };
  const value = Number(cleaned);
  if (!Number.isFinite(value) || value <= 0 || value > MAX_DEMO_PRICE) {
    return { ok: false };
  }
  return { ok: true, value };
}

/*
  Kept for compatibility with older callers and tests: returns the
  parsed value when the input is a valid price, otherwise 0 (the
  "no usable input" sentinel the demo used before). New code should
  use parsePriceInput so invalid input can be surfaced, not hidden.
*/
export function sanitizePriceInput(raw: string): number {
  const parsed = parsePriceInput(raw);
  return parsed.ok ? parsed.value : 0;
}

export function getPriceSheetWithCustomTasting(tastingPrice: number): PriceSheetItem[] {
  const normalized = tastingPrice > 0 ? tastingPrice : DEFAULT_TASTING_PRICE;
  return INITIAL_PRICE_SHEET.map((item) =>
    item.editable ? { ...item, price: normalized } : item,
  );
}

export function buildQuoteConversation(
  tastingPrice: number,
  language: SiteLanguage,
): ChatMessage[] {
  const formatted = formatPhpPrice(tastingPrice > 0 ? tastingPrice : DEFAULT_TASTING_PRICE);

  if (language === 'tl') {
    return [
      {
        id: 'q-1',
        sender: 'customer',
        text: 'Magkano ang tasting set?',
        timestamp: '8:14 PM',
      },
      {
        id: 'q-2',
        sender: 'bot',
        text: `Magandang gabi! Ang Barista Tasting Set (2 pax) ay ${formatted}. Gusto mo bang mag-book? Ano po ang full name mo?`,
        timestamp: '8:14 PM',
      },
    ];
  }

  return [
    {
      id: 'q-1',
      sender: 'customer',
      text: 'How much is the tasting set?',
      timestamp: '8:14 PM',
    },
    {
      id: 'q-2',
      sender: 'bot',
      text: `Good evening! Our Barista Tasting Set (2 pax) is ${formatted}. Would you like to book a slot? May I have your full name first?`,
      timestamp: '8:14 PM',
    },
  ];
}

export function buildBookingStepConversation(
  tastingPrice: number,
  language: SiteLanguage,
  stage: BookingStage,
): DemoConversationResult {
  const effectivePrice = tastingPrice > 0 ? tastingPrice : DEFAULT_TASTING_PRICE;
  const formatted = formatPhpPrice(effectivePrice);
  const base = buildQuoteConversation(effectivePrice, language);

  if (stage === 'quote') {
    return {
      messages: base,
      confirmed: false,
      sync: null,
    };
  }

  const isTl = language === 'tl';

  const nameReply: ChatMessage = {
    id: 'b-name-in',
    sender: 'customer',
    text: 'Marco Santos',
    timestamp: '8:14 PM',
  };

  const askMobile: ChatMessage = isTl
    ? {
        id: 'b-ask-mobile',
        sender: 'bot',
        text: 'Salamat, Marco! Ano naman ang mobile number mo?',
        timestamp: '8:14 PM',
      }
    : {
        id: 'b-ask-mobile',
        sender: 'bot',
        text: 'Thanks, Marco! What is your mobile number?',
        timestamp: '8:14 PM',
      };

  if (stage === 'ask_mobile') {
    return {
      messages: [...base, nameReply, askMobile],
      confirmed: false,
      sync: null,
    };
  }

  const mobileReply: ChatMessage = {
    id: 'b-mobile-in',
    sender: 'customer',
    text: '0917 555 0148',
    timestamp: '8:15 PM',
  };

  const askSchedule: ChatMessage = isTl
    ? {
        id: 'b-ask-schedule',
        sender: 'bot',
        text: 'Nakuha ko na. Anong petsa at oras ang gusto mong i-book?',
        timestamp: '8:15 PM',
      }
    : {
        id: 'b-ask-schedule',
        sender: 'bot',
        text: 'Got it. What preferred date and time would you like to book?',
        timestamp: '8:15 PM',
      };

  if (stage === 'ask_schedule') {
    return {
      messages: [...base, nameReply, askMobile, mobileReply, askSchedule],
      confirmed: false,
      sync: null,
    };
  }

  const scheduleReply: ChatMessage = {
    id: 'b-sched-in',
    sender: 'customer',
    text: isTl ? 'Sabado, 3:00 PM' : 'Saturday, 3:00 PM',
    timestamp: '8:15 PM',
  };

  const botConfirm: ChatMessage = isTl
    ? {
        id: 'b-confirmed',
        sender: 'bot',
        text: `Kumpirmado na, Marco! Naka-book ang Barista Tasting Set (${formatted}) mo sa Sabado, 3:00 PM. Nai-save na ito sa calendar at booking sheet, at magpapadala kami ng reminder bago ang slot mo.`,
        timestamp: '8:15 PM',
      }
    : {
        id: 'b-confirmed',
        sender: 'bot',
        text: `Confirmed, Marco! Your Barista Tasting Set (${formatted}) is booked for Saturday, 3:00 PM. It is saved to the calendar and booking sheet, and we will send a reminder before your slot.`,
        timestamp: '8:15 PM',
      };

  const sync: BookingSyncPreview = isTl
    ? {
        sheetRow: `Marco Santos · 0917 555 0148 · Barista Tasting Set · ${formatted} · Sabado 3:00 PM`,
        calendarEvent: `Sabado 3:00 PM: Marco Santos (Barista Tasting Set, ${formatted})`,
        telegramAlert: `Bagong booking: Marco Santos (0917 555 0148), Barista Tasting Set (${formatted}), Sabado 3:00 PM`,
        reminderCard: 'Naka-set ang reminder: ipapadala sa Messenger bago ang Sabado 3:00 PM na slot ni Marco Santos.',
      }
    : {
        sheetRow: `Marco Santos · 0917 555 0148 · Barista Tasting Set · ${formatted} · Sat 3:00 PM`,
        calendarEvent: `Sat 3:00 PM: Marco Santos (Barista Tasting Set, ${formatted})`,
        telegramAlert: `New booking: Marco Santos (0917 555 0148), Barista Tasting Set (${formatted}), Sat 3:00 PM`,
        reminderCard: 'Reminder scheduled: goes out on Messenger before Marco Santos arrives on Saturday at 3:00 PM.',
      };

  return {
    messages: [...base, nameReply, askMobile, mobileReply, askSchedule, scheduleReply, botConfirm],
    confirmed: true,
    sync,
  };
}

export function countConnectedAccounts(connections: DashboardConnections): number {
  return [connections.facebook, connections.google, connections.telegram].filter(Boolean).length;
}

export function canConfirmPilot(connections: DashboardConnections): boolean {
  return countConnectedAccounts(connections) === 3;
}

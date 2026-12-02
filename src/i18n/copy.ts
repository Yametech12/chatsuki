export type SiteLanguage = 'en' | 'tl';

/* GT-272: the pricing card a visitor tapped, threaded into the login
   view so its copy quotes the plan they actually picked. */
export type LoginPlan = 'pilot' | 'deposit' | 'regular';

export interface ProblemItem {
  problem: string;
  fix: string;
}

export interface BusinessTypeItem {
  type: string;
  description: string;
}

export interface SiteCopy {
  nav: {
    brand: string;
    demo: string;
    problems: string;
    howItWorks: string;
    pricing: string;
    login: string;
    startPilot: string;
    langLabelEn: string;
    langLabelTl: string;
    menuLabel: string;
    primaryAria: string;
    languageAria: string;
  };
  hero: {
    eyebrow: string;
    headline: string;
    subtext: string;
    localLine: string;
    audienceLine: string;
    primaryCta: string;
    secondaryCta: string;
    setupCallNote: string;
    pilotNote: string;
    trustItems: [string, string, string];
    showcase: {
      businessName: string;
      sampleMeta: string;
      customerQuote: string;
      botQuote: string;
      customerBooking: string;
      botConfirmed: string;
      customerLabel: string;
      botLabel: string;
      confirmedTitle: string;
      confirmedMeta: string;
      calendarLabel: string;
      calendarValue: string;
      sheetLabel: string;
      sheetValue: string;
      telegramChip: string;
      telegramValue: string;
      reminderLine: string;
    };
  };
  demo: {
    heading: string;
    subtitle: string;
    sheetTitle: string;
    sheetTag: string;
    priceLabel: string;
    priceAria: string;
    priceError: string;
    askAgainBtn: string;
    seeBookingBtn: string;
    resetBtn: string;
    businessName: string;
    previewSubtitle: string;
    languageGroupAria: string;
    customerLabel: string;
    botLabel: string;
    stepLabels: [string, string, string];
    collectingStatus: string;
    needMobileStatus: string;
    needScheduleStatus: string;
    confirmedStatus: string;
    syncHeading: string;
    sheetSyncLabel: string;
    calendarSyncLabel: string;
    telegramSyncLabel: string;
    reminderSyncLabel: string;
    belowPrimary: string;
    belowSecondary: string;
    items: {
      tasting: string;
      lounge: string;
      pastry: string;
    };
  };
  problems: {
    eyebrow: string;
    heading: string;
    items: ProblemItem[];
    gridHeading: string;
    businessTypes: BusinessTypeItem[];
  };
  howItWorks: {
    eyebrow: string;
    heading: string;
    steps: Array<{ num: string; title: string; body: string }>;
  };
  pricing: {
    heading: string;
    subtitle: string;
    parts: Array<{ label: string; title: string; body: string }>;
    pilotAmount: string;
    pilotBadge: string;
    depositLine: string;
    startInstructions: string;
    startCta: string;
    freeNote: string;
    questionsPrefix: string;
    closingLine: string;
  };
  footer: {
    mainLine: string;
    privacy: string;
    terms: string;
    ownershipLine: string;
    legalAria: string;
  };
  login: {
    backToSite: string;
    eyebrow: string;
    heading: string;
    subtitle: string;
    plans: {
      pilot: { eyebrow: string; heading: string; subtitle: string };
      deposit: { eyebrow: string; heading: string; subtitle: string };
      regular: { eyebrow: string; heading: string; subtitle: string };
    };
    businessLabel: string;
    businessPlaceholder: string;
    emailLabel: string;
    emailPlaceholder: string;
    submitBtn: string;
    errorMissingBusiness: string;
    errorInvalidEmail: string;
    googlePending: string;
  };
  dashboard: {
    backToSite: string;
    logout: string;
    eyebrow: string;
    heading: string;
    subtitleSuffix: string;
    connectedCounterSuffix: string;
    ownershipHint: string;
    connectedBadge: string;
    notConnectedBadge: string;
    cards: {
      facebook: {
        title: string;
        body: string;
        inputLabel: string;
        connectBtn: string;
        disconnectBtn: string;
      };
      google: {
        title: string;
        body: string;
        connectBtn: string;
        disconnectBtn: string;
      };
      telegram: {
        title: string;
        body: string;
        inputLabel: string;
        connectBtn: string;
        disconnectBtn: string;
      };
    };
    shareHeading: string;
    shareBody: string;
    sharePlaceholder: string;
    shareAria: string;
    pilotBadge: string;
    depositNote: string;
    confirmBtn: string;
    readyNote: string;
    incompletePrefix: string;
    incompleteSuffix: string;
    confirmedTitle: string;
    confirmedBodyPrefix: string;
    confirmedBodySuffix: string;
    real: {
      loading: string;
      loadError: string;
      retryBtn: string;
      businessHeading: string;
      businessNone: string;
      businessNameLabel: string;
      businessCategoryLabel: string;
      businessCreateBtn: string;
      oauthNote: string;
      errorBadge: string;
      nav: {
        bookings: string;
        priceSheet: string;
        connections: string;
      };
      wireCounterSuffix: string;
      confirmReasonPrefix: string;
      confirmReasonSuffix: string;
      connNameFacebook: string;
      connNameGoogle: string;
      connNameTelegram: string;
      priceSheet: {
        heading: string;
        empty: string;
        nameLabel: string;
        priceLabel: string;
        unitLabel: string;
        groupLabel: string;
        descriptionLabel: string;
        addBtn: string;
        editBtn: string;
        saveBtn: string;
        cancelBtn: string;
        activateBtn: string;
        deactivateBtn: string;
        moveUpBtn: string;
        moveDownBtn: string;
        activeBadge: string;
        inactiveBadge: string;
        botSaysPrefix: string;
      };
      bookings: {
        heading: string;
        empty: string;
        notScheduled: string;
        filterAll: string;
        colTime: string;
        colName: string;
        colService: string;
        colStatus: string;
        todayLabel: string;
        reminderLabel: string;
        statusPending: string;
        statusConfirmed: string;
        statusCancelled: string;
        statusNoShow: string;
        statusCompleted: string;
        calendarLabel: string;
        sheetLabel: string;
        telegramLabel: string;
        delivered: string;
        pending: string;
      };
    };
  };
  notFound: {
    heading: string;
    body: string;
    homeLabel: string;
  };
  legal: {
    privacyTitle: string;
    termsTitle: string;
    closeBtn: string;
    privacyParagraphs: [string, string, string];
    termsParagraphs: [string, string, string];
  };
  widget: {
    openLabel: string;
    closeLabel: string;
    dismissLabel: string;
    title: string;
    onlineLabel: string;
    greeting: string;
    chipsPrices: string;
    chipsHow: string;
    chipsRegular: string;
    chipsDeposit: string;
    chipsStart: string;
    leadCancelLabel: string;
    inputPlaceholder: string;
    inputLabel: string;
    sendLabel: string;
    capReached: string;
  };
  demoIdentity: {
    businessName: string;
    email: string;
  };
}

export const EN_COPY: SiteCopy = {
  nav: {
    brand: 'Chatsuki',
    demo: 'Demo',
    problems: 'Problems',
    howItWorks: 'How it works',
    pricing: 'Pilot pricing',
    login: 'Log in',
    startPilot: 'Start a pilot',
    langLabelEn: 'English',
    langLabelTl: 'Tagalog',
    menuLabel: 'Menu',
    primaryAria: 'Primary navigation',
    languageAria: 'Site language',
  },
  hero: {
    eyebrow: 'CONNECT ONCE, REPLY FOREVER',
    headline: 'Reply to every customer in seconds. Never lose a booking again.',
    subtext:
      "Chatsuki answers your business's Messenger for you. It quotes the prices from your own price sheet, collects the booking, and sends it to your calendar, your booking sheet, and your phone. Every confirmed booking also reaches your phone by Telegram.",
    localLine: 'Even when the store is closed, someone still answers your customers.',
    audienceLine: 'Built for cafes, restaurants, salons, spas, shops, and clinics.',
    primaryCta: 'Start a pilot',
    secondaryCta: 'See the demo',
    setupCallNote: 'Your pilot begins with a short setup call.',
    pilotNote:
      'Pilot setup is ₱5,500 one time. Logging in is free, and you pay only when you confirm your pilot.',
    trustItems: [
      'Your accounts stay under your name',
      'We never see your passwords',
      'Disconnect anytime',
    ],
    showcase: {
      businessName: 'Kape Kalma Cafe',
      sampleMeta: 'Sample booking · Messenger',
      customerQuote: 'How much is the Barista Tasting Set?',
      botQuote:
        'It is ₱1,500 for 2 pax from our sheet. Share your name, mobile number, and preferred schedule to book.',
      customerBooking: 'Marco Santos · 0917 555 0148 · Sat 3:00 PM',
      botConfirmed: 'Confirmed for Saturday, 3:00 PM. Added to our calendar and reminder list.',
      customerLabel: 'Customer',
      botLabel: 'Chatsuki Bot',
      confirmedTitle: 'Marco Santos · Sat 3:00 PM',
      confirmedMeta: 'Sample booking · Confirmed',
      calendarLabel: 'Google Calendar',
      calendarValue: 'Sat 3:00 PM · Barista Tasting Set (₱1,500)',
      sheetLabel: 'Booking Sheet',
      sheetValue: 'Row added · 0917 555 0148',
      telegramChip: 'Telegram alert',
      telegramValue: 'Sent to owner phone',
      reminderLine: 'Reminder goes out before the slot',
    },
  },
  demo: {
    heading: 'See how the bot quotes your sheet',
    subtitle:
      'Sample demo with sample prices. Edit the tasting set price below and ask again to see the bot reply update.',
    sheetTitle: 'Sample Price Sheet',
    sheetTag: 'Cafe sample',
    priceLabel: 'SAMPLE TASTING PRICE',
    priceAria: 'Sample tasting price in pesos',
    priceError:
      'That is not a usable price. Enter an amount above zero, like 1500 or 1500.50. Your last price stays in place until you do.',
    askAgainBtn: 'Ask again',
    seeBookingBtn: 'See a booking happen',
    resetBtn: 'Reset the demo',
    businessName: 'Kape Kalma Cafe',
    previewSubtitle: 'Messenger preview · Replies in seconds',
    languageGroupAria: 'Demo reply language',
    customerLabel: 'Customer',
    botLabel: 'Chatsuki Bot',
    stepLabels: ['1. Name', '2. Mobile', '3. Schedule'],
    collectingStatus: 'Asking for full name first. Nothing is booked yet.',
    needMobileStatus: 'Name saved. Waiting for mobile number and schedule.',
    needScheduleStatus: 'Name and mobile saved. Waiting for preferred schedule.',
    confirmedStatus: 'All three given. Booking confirmed and reminder scheduled.',
    syncHeading: 'Sent automatically on confirmation',
    sheetSyncLabel: 'Booking sheet:',
    calendarSyncLabel: 'Calendar event:',
    telegramSyncLabel: 'Telegram alert:',
    reminderSyncLabel: 'Reminder card:',
    belowPrimary:
      'Built for independent local businesses (cafes, restaurants, salons, spas, shops, and clinics), from a single spot to a few branches. It runs on the Facebook Page, Google account, and phone you already have. No new equipment, no software to install.',
    belowSecondary:
      'This sample shows three services. Your real price sheet holds your full list, and the bot quotes only what is written there.',
    items: {
      tasting: 'Barista Tasting Set (2 pax)',
      lounge: 'Private Lounge Table (4 pax)',
      pastry: 'Pastry & Pour-Over Pairing',
    },
  },
  problems: {
    eyebrow: 'PROBLEMS WE SOLVE',
    heading: 'The daily headaches of a local business, handled.',
    items: [
      {
        problem: '"Pila?" asked 50 times a day',
        fix: 'the bot answers from your own price sheet, in seconds.',
      },
      {
        problem: 'Inquiries after closing',
        fix: 'Chatsuki replies even when the store is closed.',
      },
      {
        problem: 'Bookings lost in chat',
        fix: 'every confirmed booking reaches your calendar, your booking sheet, and your phone.',
      },
      {
        problem: 'Customers forget',
        fix: 'a reminder goes out before their slot.',
      },
      {
        problem: 'Staff stuck on chats',
        fix: 'your team serves walk-ins while the bot handles Messenger.',
      },
    ],
    gridHeading: 'Built for businesses like yours',
    businessTypes: [
      {
        type: 'Cafes',
        description: 'table reservations and pre-orders answered instantly, even after closing.',
      },
      {
        type: 'Restaurants',
        description: 'peak-hour inquiry floods handled without extra staff.',
      },
      {
        type: 'Salons and barbershops',
        description: 'chairs stop sitting empty from no-shows.',
      },
      {
        type: 'Spas',
        description: 'bookings and reschedules collected while therapists work.',
      },
      {
        type: 'Laundry',
        description: "pickup and delivery requests, plus 'ready na?' follow-ups, automated.",
      },
      {
        type: 'Car wash and detailing',
        description: 'slots reserved by chat, packages quoted instantly.',
      },
      {
        type: 'Clinics',
        description: 'appointment requests collected with name, mobile, and schedule, every time.',
      },
      {
        type: 'Fitness studios',
        description: 'class slots and trial inquiries answered in seconds.',
      },
      {
        type: 'Pet services',
        description: 'grooming and vet appointments booked without phone tag.',
      },
      {
        type: 'Pickleball and sports courts',
        description:
          'court slots reserved, rates quoted, reminders sent so paid hours do not go empty.',
      },
    ],
  },
  howItWorks: {
    eyebrow: 'How it works',
    heading: "From a customer's first message to a booking on your phone, in three steps.",
    steps: [
      {
        num: '01',
        title: 'Customers ask on Messenger',
        body: 'Prices, hours, services. The bot only quotes what is written in your price sheet. Change a price in the sheet and the next answer uses it.',
      },
      {
        num: '02',
        title: 'The bot collects the booking',
        body: 'Name, mobile number, preferred date and time. Nothing is booked until all three are given.',
      },
      {
        num: '03',
        title: 'You see it instantly',
        body: 'A row in your booking sheet, an event on your calendar, and a Telegram alert on your phone.',
      },
    ],
  },
  pricing: {
    heading: 'Start with a pilot setup',
    subtitle:
      'We set up a Messenger bot on your own Page: it answers price and service questions from your price sheet, collects bookings, and sends every confirmed booking to your calendar, booking sheet, and Telegram.',
    parts: [
      {
        label: 'YOUR PART (ABOUT 15 MINUTES)',
        title: 'You sign in and share your list',
        body: 'Send us your price list and business hours, then sign in to your own Facebook, Google, and Telegram using your own accounts.',
      },
      {
        label: 'OUR PART',
        title: 'We configure everything',
        body: 'We load your price list into the bot, connect your accounts, and test real bookings end to end on your Page.',
      },
      {
        label: 'TOGETHER (LIVE WALKTHROUGH)',
        title: 'You see it answer, then it is live',
        body: 'We walk you through the bot live on your own Page. The remaining ₱2,750 is due only at this walkthrough, when you see it work.',
      },
    ],
    pilotAmount: '₱5,500',
    pilotBadge: 'ONE-TIME PILOT',
    depositLine: '₱2,750 deposit to start · ₱2,750 due at the live walkthrough · Regular setup ₱12,000',
    startInstructions:
      'To get started, log in with Google, then finish the three connections in your dashboard.',
    startCta: 'Start a pilot',
    freeNote: 'Free to log in and connect. You pay only when you confirm your pilot.',
    questionsPrefix: 'Questions first? Email us at',
    closingLine:
      'Ready when you are: log in, connect your three accounts, and your customers get an answer in seconds, even while you work.',
  },
  footer: {
    mainLine:
      'Chatsuki. Built for Philippine local businesses: cafes, restaurants, salons, spas, shops, and clinics.',
    privacy: 'Privacy',
    terms: 'Terms',
    ownershipLine:
      'Your accounts stay yours. You can disconnect Chatsuki anytime from your Facebook Settings and your Google Account.',
    legalAria: 'Legal',
  },
  login: {
    backToSite: 'Back to site',
    eyebrow: 'Pilot dashboard access',
    heading: 'Log in with Google',
    subtitle:
      'Sign in to connect your Facebook Page, Google Calendar & Sheet, and Telegram alerts. Logging in is free, and you pay only when you confirm your ₱5,500 pilot.',
    plans: {
      pilot: {
        eyebrow: 'Pilot dashboard access',
        heading: 'Log in with Google',
        subtitle:
          'Sign in to connect your Facebook Page, Google Calendar & Sheet, and Telegram alerts. Logging in is free, and you pay only when you confirm your ₱5,500 pilot.',
      },
      deposit: {
        eyebrow: 'Reserve your pilot slot',
        heading: 'Log in with Google',
        subtitle:
          'Sign in to connect your Facebook Page, Google Calendar & Sheet, and Telegram alerts. Logging in is free. You picked the deposit: ₱2,750 now to hold your pilot slot, and the remaining ₱2,750 only at the live walkthrough, once you have seen the bot replying on your Page.',
      },
      regular: {
        eyebrow: 'Regular setup access',
        heading: 'Log in with Google',
        subtitle:
          'Sign in to connect your Facebook Page, Google Calendar & Sheet, and Telegram alerts. Logging in is free, and you pay only when you confirm your ₱12,000 regular setup.',
      },
    },
    businessLabel: 'Business name',
    businessPlaceholder: 'e.g. Kape Kalma Cafe',
    emailLabel: 'Google account email',
    emailPlaceholder: 'you@gmail.com',
    submitBtn: 'Continue with Google',
    errorMissingBusiness: 'Please enter your business name.',
    errorInvalidEmail: 'Please enter a valid Google email address.',
    googlePending:
      'Google sign-in is being activated for this site. Please check back shortly, or email epimetheus.support@gmail.com and we will set you up directly.',
  },
  dashboard: {
    backToSite: 'Back to site',
    logout: 'Log out',
    eyebrow: 'Pilot setup dashboard',
    heading: 'Your three connections',
    subtitleSuffix: 'Finish connecting your accounts below. Logging in and connecting are free.',
    connectedCounterSuffix: 'of 3 connected',
    ownershipHint: 'Your accounts stay under your name',
    connectedBadge: 'Connected',
    notConnectedBadge: 'Not connected',
    cards: {
      facebook: {
        title: '1. Facebook Page',
        body: 'Replies to customer Messenger messages on your own business Page.',
        inputLabel: 'Page name',
        connectBtn: 'Connect Facebook Page',
        disconnectBtn: 'Disconnect Facebook',
      },
      google: {
        title: '2. Google Calendar & Sheet',
        body: 'Reads your price sheet and writes every confirmed booking to your calendar and sheet.',
        connectBtn: 'Connect Google',
        disconnectBtn: 'Disconnect Google',
      },
      telegram: {
        title: '3. Telegram Alerts',
        body: 'Sends instant booking alerts and reminder updates straight to your phone.',
        inputLabel: 'Telegram username',
        connectBtn: 'Connect Telegram',
        disconnectBtn: 'Disconnect Telegram',
      },
    },
    shareHeading: 'Share your price list & hours',
    shareBody:
      'Paste your Google Sheet link or summarize your business hours and services. We load everything into your bot.',
    sharePlaceholder:
      'Example: Open daily 9 AM to 9 PM. Paste Google Sheet link or list key items & prices...',
    shareAria: 'Price list and business hours',
    pilotBadge: '₱5,500 one-time pilot',
    depositNote: '₱2,750 deposit to start · ₱2,750 balance due at the live walkthrough',
    confirmBtn: 'Confirm ₱5,500 pilot',
    readyNote: 'All 3 accounts connected. Ready to confirm.',
    incompletePrefix: 'Connect all 3 accounts above (',
    incompleteSuffix: '/3) to confirm your pilot.',
    confirmedTitle: 'Pilot request recorded',
    confirmedBodyPrefix: "We'll reach out to",
    confirmedBodySuffix:
      'with the ₱2,750 deposit details and begin your setup. Questions? Email epimetheus.support@gmail.com.',
    real: {
      loading: 'Loading your saved setup...',
      loadError: 'We could not load this section. Please try again.',
      retryBtn: 'Retry',
      businessHeading: 'Your business profile',
      businessNone:
        'No business profile yet. Create one below and your connections, price sheet, and bookings will live under it.',
      businessNameLabel: 'Business name',
      businessCategoryLabel: 'Category',
      businessCreateBtn: 'Create business profile',
      oauthNote:
        'This connection is completed together with the Chatsuki team during your setup, so there is nothing to authorize here yet.',
      errorBadge: 'Connection error',
      nav: {
        bookings: 'Bookings',
        priceSheet: 'Price sheet',
        connections: 'Connections',
      },
      wireCounterSuffix: 'OF 3 CONNECTED',
      confirmReasonPrefix: 'Enables at 3 of 3 connected. Connect ',
      confirmReasonSuffix: ' to finish.',
      connNameFacebook: 'Facebook Page',
      connNameGoogle: 'Google Calendar',
      connNameTelegram: 'Telegram alerts',
      priceSheet: {
        heading: 'Your price sheet',
        empty: 'No price items yet. Add your first item below and the bot will quote it exactly as written.',
        nameLabel: 'Item name',
        priceLabel: 'Price (₱)',
        unitLabel: 'Unit (optional)',
        groupLabel: 'Group (optional)',
        descriptionLabel: 'Description (optional)',
        addBtn: 'Add item',
        editBtn: 'Edit',
        saveBtn: 'Save',
        cancelBtn: 'Cancel',
        activateBtn: 'Activate',
        deactivateBtn: 'Deactivate',
        moveUpBtn: 'Move up',
        moveDownBtn: 'Move down',
        activeBadge: 'Active',
        inactiveBadge: 'Inactive',
        botSaysPrefix: 'The bot will say:',
      },
      bookings: {
        heading: 'Bookings',
        empty: 'No bookings in this view yet.',
        notScheduled: 'Not scheduled yet',
        filterAll: 'All',
        colTime: 'Time',
        colName: 'Name',
        colService: 'Service',
        colStatus: 'Status',
        todayLabel: 'Today',
        reminderLabel: 'Reminder',
        statusPending: 'Pending',
        statusConfirmed: 'Confirmed',
        statusCancelled: 'Cancelled',
        statusNoShow: 'No show',
        statusCompleted: 'Completed',
        calendarLabel: 'Calendar',
        sheetLabel: 'Sheet',
        telegramLabel: 'Telegram',
        delivered: 'Delivered',
        pending: 'Pending',
      },
    },
  },
  notFound: {
    heading: 'This page could not be found',
    body: 'The link may be old, or the page may have moved. Head back to the Chatsuki home page.',
    homeLabel: 'Back to home',
  },
  legal: {
    privacyTitle: 'Privacy Policy',
    termsTitle: 'Terms of Service',
    closeBtn: 'Close',
    privacyParagraphs: [
      'Chatsuki connects strictly to the Facebook Page, Google account, and Telegram chat you authorize under your own name.',
      'We never see or store your passwords. Customer booking details (name, mobile number, and preferred schedule) are written directly to your own Google Sheet, Google Calendar, and Telegram alert channel.',
      'You can disconnect Chatsuki anytime from your Facebook Settings and your Google Account. For questions, email epimetheus.support@gmail.com.',
    ],
    termsParagraphs: [
      'The Chatsuki pilot setup is a ₱5,500 one-time service (₱2,750 deposit to start, with the remaining ₱2,750 balance due only at the live walkthrough when you see the bot answer on your Page). Regular setup is ₱12,000.',
      'The bot quotes only what is written in your connected price sheet and does not confirm a booking until a customer provides their name, mobile number, and preferred schedule.',
      'Support and inquiries: epimetheus.support@gmail.com.',
    ],
  },
  widget: {
    openLabel: 'Chat with Chatsuki',
    closeLabel: 'Close chat',
    dismissLabel: 'Dismiss greeting',
    title: 'Chatsuki',
    onlineLabel: 'Online now',
    greeting:
      'Hi, I am Chatsuki, the front desk of this site. Ask me about prices, how it works, or starting a pilot.',
    chipsPrices: 'How much is the pilot?',
    chipsHow: 'How does it work?',
    chipsRegular: 'What is included in the regular plan?',
    chipsDeposit: 'How do I pay the deposit?',
    chipsStart: 'Start a pilot',
    leadCancelLabel: 'Cancel',
    inputPlaceholder: 'Type your message…',
    inputLabel: 'Message Chatsuki',
    sendLabel: 'Send',
    capReached:
      'We have covered a lot in this chat. For anything else, email epimetheus.support@gmail.com or tap Start a pilot and we will set up a call.',
  },
  demoIdentity: {
    businessName: 'Kape Kalma Cafe (sample business)',
    email: 'sample@kapekalma.ph',
  },
};

export const TL_COPY: SiteCopy = {
  nav: {
    brand: 'Chatsuki',
    demo: 'Ang Demo',
    problems: 'Solusyon',
    howItWorks: 'Paano gumagana',
    pricing: 'Presyo ng pilot',
    login: 'Mag-log in',
    startPilot: 'Simulan ang pilot',
    langLabelEn: 'English',
    langLabelTl: 'Tagalog',
    menuLabel: 'Menu',
    primaryAria: 'Pangunahing nabigasyon',
    languageAria: 'Wika ng site',
  },
  hero: {
    eyebrow: 'ISANG CONNECT LANG, TULOY-TULOY ANG REPLY',
    headline: 'Sumagot sa bawat customer sa ilang segundo. Huwag nang mawalan ng booking.',
    subtext:
      'Si Chatsuki ang sumasagot sa Messenger ng business mo. Kinukuha niya ang presyo mula mismo sa price sheet mo, kinokolekta ang booking, at ipinapadala agad sa calendar, booking sheet, at phone mo. Bawat confirmed booking ay may abiso rin sa Telegram mo.',
    localLine: 'Kahit sarado na ang store, may sumasagot sa customer.',
    audienceLine: 'Para sa mga cafe, restaurant, salon, spa, shop, at clinic.',
    primaryCta: 'Simulan ang pilot',
    secondaryCta: 'Tingnan ang demo',
    setupCallNote: 'Nagsisimula ang pilot sa isang maikling setup call.',
    pilotNote:
      '₱5,500 isang beses para sa pilot setup. Libre mag-log in, at magbabayad ka lang kapag kinumpirma mo na ang pilot.',
    trustItems: [
      'Nasa pangalan mo ang lahat ng account mo',
      'Hindi namin nakikita ang password mo',
      'Pwedeng i-disconnect kahit kailan',
    ],
    showcase: {
      businessName: 'Kape Kalma Cafe',
      sampleMeta: 'Halimbawang booking · Messenger',
      customerQuote: 'Magkano ang Barista Tasting Set?',
      botQuote:
        '₱1,500 ito para sa 2 pax mula sa sheet namin. Ipadala ang pangalan, mobile number, at gustong schedule para ma-book.',
      customerBooking: 'Marco Santos · 0917 555 0148 · Sabado 3:00 PM',
      botConfirmed: 'Kumpirmado sa Sabado, 3:00 PM. Nailagay na sa calendar at reminder list.',
      customerLabel: 'Kliyente',
      botLabel: 'Chatsuki Bot',
      confirmedTitle: 'Marco Santos · Sabado 3:00 PM',
      confirmedMeta: 'Halimbawang booking · Kumpirmado',
      calendarLabel: 'Google Calendar',
      calendarValue: 'Sabado 3:00 PM · Barista Tasting Set (₱1,500)',
      sheetLabel: 'Booking Sheet',
      sheetValue: 'Bagong row · 0917 555 0148',
      telegramChip: 'Telegram alert',
      telegramValue: 'Naipadala sa phone ng owner',
      reminderLine: 'May reminder bago ang slot nila',
    },
  },
  demo: {
    heading: 'Tingnan kung paano mag-quote ang bot mula sa sheet mo',
    subtitle:
      'Sample demo na may sample na presyo. Palitan ang presyo ng tasting set sa baba at magtanong ulit para makita ang updated na sagot ng bot.',
    sheetTitle: 'Halimbawang Listahan ng Presyo',
    sheetTag: 'Halimbawa ng cafe',
    priceLabel: 'SAMPLE PRESYO NG TASTING SET',
    priceAria: 'Sample presyo ng tasting set sa piso',
    priceError:
      'Hindi magagamit ang presyong iyan. Maglagay ng halagang higit sa zero, gaya ng 1500 o 1500.50. Mananatili ang huling presyo mo hangga’t hindi ka naglalagay ng bago.',
    askAgainBtn: 'Magtanong ulit',
    seeBookingBtn: 'Tingnan ang pag-book',
    resetBtn: 'I-reset ang demo',
    businessName: 'Kape Kalma Cafe',
    previewSubtitle: 'Silip sa Messenger · Sumasagot sa ilang segundo',
    languageGroupAria: 'Wika ng demo reply',
    customerLabel: 'Kliyente',
    botLabel: 'Chatsuki Bot',
    stepLabels: ['1. Pangalan', '2. Mobile number', '3. Iskedyul'],
    collectingStatus: 'Pangalan muna ang hinihingi. Hindi pa kumpirmado ang booking.',
    needMobileStatus: 'Nakuha na ang pangalan. Hinihintay pa ang mobile number at schedule.',
    needScheduleStatus: 'Nakuha na ang pangalan at mobile. Hinihintay pa ang schedule.',
    confirmedStatus: 'Kumpleto na ang tatlo. Kumpirmado na ang booking at naka-set ang reminder.',
    syncHeading: 'Awtomatikong ipinapadala pagka-confirm',
    sheetSyncLabel: 'Booking sheet:',
    calendarSyncLabel: 'Event sa calendar:',
    telegramSyncLabel: 'Telegram alert:',
    reminderSyncLabel: 'Reminder card:',
    belowPrimary:
      'Ginawa para sa mga independent local business (cafe, restaurant, salon, spa, shop, at clinic), mula isang branch hanggang ilang branch. Gumagana ito sa Facebook Page, Google account, at phone na gamit mo na. Walang bagong gamit, walang kailangang i-install na software.',
    belowSecondary:
      'Tatlong serbisyo lang ang ipinapakita sa sample na ito. Ang totoong price sheet mo ang maglalaman ng buong listahan, at kung ano lang ang nakasulat doon ang sasagutin ng bot.',
    items: {
      tasting: 'Barista Tasting Set (2 pax)',
      lounge: 'Private Lounge Table (4 pax)',
      pastry: 'Pastry & Pour-Over Pairing',
    },
  },
  problems: {
    eyebrow: 'MGA PROBLEMANG SINOSOLUSYONAN',
    heading: 'Ang araw-araw na sakit ng ulo ng local business, maayos na.',
    items: [
      {
        problem: '50 beses sa isang araw may nagtatanong ng "Magkano?"',
        fix: 'sumasagot ang bot mula sa sarili mong price sheet sa ilang segundo.',
      },
      {
        problem: 'May nagme-message pagkatapos magsara',
        fix: 'sumasagot pa rin si Chatsuki kahit sarado na ang store.',
      },
      {
        problem: 'Nawawala ang booking sa haba ng chat',
        fix: 'bawat confirmed booking ay pumapasok sa calendar, booking sheet, at phone mo.',
      },
      {
        problem: 'Nakakalimot ang customer',
        fix: 'may reminder na lumalabas bago ang slot nila.',
      },
      {
        problem: 'Naaabala ang staff kakasagot sa chat',
        fix: 'nakaka-focus ang team mo sa walk-in habang si bot ang bahala sa Messenger.',
      },
    ],
    gridHeading: 'Bagay sa ganitong mga negosyo',
    businessTypes: [
      {
        type: 'Mga Cafe',
        description: 'nasasagot agad ang table reservation at pre-order, kahit sarado na.',
      },
      {
        type: 'Mga Restaurant',
        description: 'kayang-kaya ang sabay-sabay na tanong sa peak hours kahit walang dagdag na staff.',
      },
      {
        type: 'Mga Salon at Barbershop',
        description: 'hindi na nababakante ang upuan dahil sa mga hindi sumisipot.',
      },
      {
        type: 'Mga Spa',
        description: 'nakokolekta ang booking at reschedule habang may inaasikasong client ang therapist.',
      },
      {
        type: 'Mga Laundry Shop',
        description: "automated ang pickup at delivery request, pati ang follow-up na 'ready na?'.",
      },
      {
        type: 'Mga Car Wash at Detailing',
        description: 'naka-reserve ang slot sa chat at na-quote agad ang mga package.',
      },
      {
        type: 'Mga Clinic',
        description: 'palaging kumpleto ang appointment request: may pangalan, mobile, at schedule.',
      },
      {
        type: 'Mga Fitness Studio',
        description: 'nasasagot sa ilang segundo ang class slot at trial inquiry.',
      },
      {
        type: 'Pet Services',
        description: 'nakakapagpa-book ng grooming at vet visit nang hindi naghihintayan sa tawag.',
      },
      {
        type: 'Pickleball at Sports Courts',
        description:
          'naipapa-reserve ang court slot, naibibigay ang rate, at may reminder para hindi sayang ang bayad na oras.',
      },
    ],
  },
  howItWorks: {
    eyebrow: 'Paano gumagana',
    heading: 'Mula sa unang message ng customer hanggang sa booking sa phone mo, sa tatlong hakbang.',
    steps: [
      {
        num: '01',
        title: 'Magtatanong ang customer sa Messenger',
        body: 'Presyo, oras ng bukas, serbisyo. Kung ano lang ang nakasulat sa price sheet mo ang sasabihin ng bot. Palitan ang presyo sa sheet at iyon na agad ang susunod na sagot.',
      },
      {
        num: '02',
        title: 'Kokolektahin ng bot ang booking',
        body: 'Pangalan, mobile number, at gustong petsa at oras. Walang ma-bo-book hangga’t hindi ibinibigay ang tatlo.',
      },
      {
        num: '03',
        title: 'Makikita mo agad',
        body: 'May bagong row sa booking sheet mo, event sa calendar mo, at Telegram alert sa phone mo.',
      },
    ],
  },
  pricing: {
    heading: 'Magsimula sa pilot setup',
    subtitle:
      'Ise-set up namin ang Messenger bot sa sarili mong Page: sumasagot ito ng presyo at serbisyo mula sa price sheet mo, kumokolekta ng booking, at nagpapadala ng bawat confirmed booking sa calendar, booking sheet, at Telegram mo.',
    parts: [
      {
        label: 'IYONG BAHAGI (MGA 15 MINUTO)',
        title: 'Mag-sign in at ibahagi ang listahan mo',
        body: 'Ipadala sa amin ang price list at business hours mo, tapos mag-sign in sa sarili mong Facebook, Google, at Telegram gamit ang sarili mong mga account.',
      },
      {
        label: 'AMING BAHAGI',
        title: 'Kami ang mag-aayos ng lahat',
        body: 'Ilalagay namin ang price list mo sa bot, ikokonekta ang mga account mo, at ite-test ang totoong booking mula umpisa hanggang dulo sa Page mo.',
      },
      {
        label: 'MAGKASAMA (LIVE WALKTHROUGH)',
        title: 'Makikita mong sumagot, tapos live na',
        body: 'Ipapakita namin sa iyo nang live ang bot sa sarili mong Page. Ang natitirang ₱2,750 ay sa walkthrough na ito lang babayaran kapag nakita mo nang gumagana.',
      },
    ],
    pilotAmount: '₱5,500',
    pilotBadge: 'ISANG BESES NA PILOT',
    depositLine: '₱2,750 deposit para magsimula · ₱2,750 sa live walkthrough · Regular setup ₱12,000',
    startInstructions:
      'Para magsimula, mag-log in gamit ang Google, tapos tapusin ang tatlong koneksyon sa dashboard mo.',
    startCta: 'Simulan ang pilot',
    freeNote: 'Libre mag-log in at mag-connect. Magbabayad ka lang kapag kinumpirma mo ang pilot.',
    questionsPrefix: 'May tanong muna? Mag-email sa',
    closingLine:
      'Handa na kung handa ka na: mag-log in, ikonekta ang tatlong account mo, at makakatanggap ng sagot ang mga customer mo sa ilang segundo kahit abala ka.',
  },
  footer: {
    mainLine:
      'Chatsuki. Ginawa para sa mga local business sa Pilipinas: cafe, restaurant, salon, spa, shop, at clinic.',
    privacy: 'Pribasiya',
    terms: 'Mga Tuntunin',
    ownershipLine:
      'Mananatiling sa iyo ang mga account mo. Pwedeng i-disconnect si Chatsuki kahit kailan sa Facebook Settings at sa Google Account mo.',
    legalAria: 'Legal',
  },
  login: {
    backToSite: 'Bumalik sa site',
    eyebrow: 'Pagpasok sa pilot dashboard',
    heading: 'Mag-log in gamit ang Google',
    subtitle:
      'Mag-log in para ikonekta ang Facebook Page, Google Calendar & Sheet, at mga alerto sa Telegram mo. Libre ang pag-log in, at magbabayad ka lang kapag kinumpirma mo ang ₱5,500 pilot.',
    plans: {
      pilot: {
        eyebrow: 'Pagpasok sa pilot dashboard',
        heading: 'Mag-log in gamit ang Google',
        subtitle:
          'Mag-log in para ikonekta ang Facebook Page, Google Calendar & Sheet, at mga alerto sa Telegram mo. Libre ang pag-log in, at magbabayad ka lang kapag kinumpirma mo ang ₱5,500 pilot.',
      },
      deposit: {
        eyebrow: 'I-reserve ang pilot slot mo',
        heading: 'Mag-log in gamit ang Google',
        subtitle:
          'Mag-log in para ikonekta ang Facebook Page, Google Calendar & Sheet, at mga alerto sa Telegram mo. Libre ang pag-log in. Pinili mo ang deposit: ₱2,750 ngayon para ma-hold ang pilot slot mo, at ang natitirang ₱2,750 ay sa live walkthrough lang, kapag nakita mo nang sumasagot ang bot sa Page mo.',
      },
      regular: {
        eyebrow: 'Pagpasok sa regular setup',
        heading: 'Mag-log in gamit ang Google',
        subtitle:
          'Mag-log in para ikonekta ang Facebook Page, Google Calendar & Sheet, at mga alerto sa Telegram mo. Libre ang pag-log in, at magbabayad ka lang kapag kinumpirma mo ang ₱12,000 regular setup mo.',
      },
    },
    businessLabel: 'Pangalan ng negosyo',
    businessPlaceholder: 'hal. Kape Kalma Cafe',
    emailLabel: 'Email ng Google account',
    emailPlaceholder: 'ikaw@gmail.com',
    submitBtn: 'Magpatuloy gamit ang Google',
    errorMissingBusiness: 'Ilagay muna ang pangalan ng negosyo mo.',
    errorInvalidEmail: 'Ilagay ang tamang Google email address.',
    googlePending:
      'Ina-activate pa ang Google sign-in para sa site na ito. Pakibalik na lang mamaya, o mag-email sa epimetheus.support@gmail.com at kami na ang magse-setup para sa iyo.',
  },
  dashboard: {
    backToSite: 'Bumalik sa site',
    logout: 'Mag-log out',
    eyebrow: 'Dashboard ng pilot setup',
    heading: 'Ang tatlong koneksyon mo',
    subtitleSuffix: 'Tapusin ang pagkonekta ng mga account sa baba. Libre ang pag-log in at pag-connect.',
    connectedCounterSuffix: 'sa 3 nakakonekta',
    ownershipHint: 'Nasa pangalan mo pa rin ang lahat ng account',
    connectedBadge: 'Nakakonekta',
    notConnectedBadge: 'Hindi pa nakakonekta',
    cards: {
      facebook: {
        title: '1. Facebook Page',
        body: 'Sumasagot sa mga Messenger message ng customer sa sarili mong business Page.',
        inputLabel: 'Pangalan ng Page',
        connectBtn: 'Ikonekta ang Facebook Page',
        disconnectBtn: 'I-disconnect ang Facebook',
      },
      google: {
        title: '2. Google Calendar & Sheet',
        body: 'Bumabasa ng price sheet mo at nagsusulat ng bawat confirmed booking sa calendar at sheet mo.',
        connectBtn: 'Ikonekta ang Google',
        disconnectBtn: 'I-disconnect ang Google',
      },
      telegram: {
        title: '3. Mga Alerto sa Telegram',
        body: 'Nagpapadala ng agarang booking alert at reminder update direkta sa phone mo.',
        inputLabel: 'Username sa Telegram',
        connectBtn: 'Ikonekta ang Telegram',
        disconnectBtn: 'I-disconnect ang Telegram',
      },
    },
    shareHeading: 'Ibahagi ang price list at oras ng bukas',
    shareBody:
      'I-paste ang Google Sheet link mo o ilista ang oras ng bukas at mga serbisyo. Ilalagay namin lahat sa bot mo.',
    sharePlaceholder:
      'Halimbawa: Bukas araw-araw 9 AM hanggang 9 PM. I-paste ang Google Sheet link o ilista ang mga serbisyo at presyo...',
    shareAria: 'Price list at oras ng negosyo',
    pilotBadge: '₱5,500 isang beses na pilot',
    depositNote: '₱2,750 deposit para magsimula · ₱2,750 na balanse sa live walkthrough',
    confirmBtn: 'Kumpirmahin ang ₱5,500 pilot',
    readyNote: 'Nakakonekta na ang lahat ng 3 account. Handa nang kumpirmahin.',
    incompletePrefix: 'Ikonekta muna ang lahat ng 3 account sa itaas (',
    incompleteSuffix: '/3) bago kumpirmahin ang pilot.',
    confirmedTitle: 'Naitala na ang pilot request',
    confirmedBodyPrefix: 'Makikipag-ugnayan kami sa',
    confirmedBodySuffix:
      'para sa detalye ng ₱2,750 deposit at sisimulan na ang setup mo. May tanong? Mag-email sa epimetheus.support@gmail.com.',
    real: {
      loading: 'Nilo-load ang naka-save mong setup...',
      loadError: 'Hindi namin na-load ang bahaging ito. Pakisubukan ulit.',
      retryBtn: 'Subukan ulit',
      businessHeading: 'Profile ng negosyo mo',
      businessNone:
        'Wala ka pang business profile. Gumawa ng isa sa baba at dito mapupunta ang mga koneksyon, price sheet, at booking mo.',
      businessNameLabel: 'Pangalan ng negosyo',
      businessCategoryLabel: 'Kategorya',
      businessCreateBtn: 'Gumawa ng business profile',
      oauthNote:
        'Ang koneksyong ito ay kinukumpleto kasama ng Chatsuki team habang nagse-setup ka, kaya wala ka pang kailangang i-authorize dito.',
      errorBadge: 'May error sa koneksyon',
      nav: {
        bookings: 'Mga booking',
        priceSheet: 'Price sheet mo',
        connections: 'Mga koneksyon',
      },
      wireCounterSuffix: 'SA 3 KONEKTADO',
      confirmReasonPrefix: 'Magagamit kapag 3 sa 3 ang nakakonekta. Ikonekta ang ',
      confirmReasonSuffix: ' para matapos.',
      connNameFacebook: 'Facebook Page',
      connNameGoogle: 'Google Calendar',
      connNameTelegram: 'Telegram',
      priceSheet: {
        heading: 'Price sheet mo',
        empty: 'Wala pang item sa presyo. Idagdag ang una mong item sa baba at iyon mismo ang sasabihin ng bot.',
        nameLabel: 'Pangalan ng item',
        priceLabel: 'Presyo (₱)',
        unitLabel: 'Unit (opsyonal)',
        groupLabel: 'Grupo (opsyonal)',
        descriptionLabel: 'Deskripsyon (opsyonal)',
        addBtn: 'Magdagdag ng item',
        editBtn: 'I-edit',
        saveBtn: 'I-save',
        cancelBtn: 'Kanselahin',
        activateBtn: 'I-activate',
        deactivateBtn: 'I-deactivate',
        moveUpBtn: 'Itaas',
        moveDownBtn: 'Ibaba',
        activeBadge: 'Aktibo',
        inactiveBadge: 'Hindi aktibo',
        botSaysPrefix: 'Sasabihin ng bot:',
      },
      bookings: {
        heading: 'Mga booking',
        empty: 'Wala pang booking sa view na ito.',
        notScheduled: 'Hindi pa naka-schedule',
        filterAll: 'Lahat',
        colTime: 'Oras',
        colName: 'Pangalan',
        colService: 'Serbisyo',
        colStatus: 'Status',
        todayLabel: 'Ngayon',
        reminderLabel: 'Paalala',
        statusPending: 'Nakabinbin',
        statusConfirmed: 'Kumpirmado',
        statusCancelled: 'Kinansela',
        statusNoShow: 'Hindi sumipot',
        statusCompleted: 'Tapos na',
        calendarLabel: 'Calendar',
        sheetLabel: 'Sheet',
        telegramLabel: 'Telegram',
        delivered: 'Naipadala na',
        pending: 'Nakabinbin',
      },
    },
  },
  notFound: {
    heading: 'Hindi makita ang page na ito',
    body: 'Baka luma na ang link, o nalipat na ang page. Bumalik sa home page ng Chatsuki.',
    homeLabel: 'Bumalik sa home',
  },
  legal: {
    privacyTitle: 'Patakaran sa Privacy',
    termsTitle: 'Mga Tuntunin ng Serbisyo',
    closeBtn: 'Isara',
    privacyParagraphs: [
      'Kumokonekta lang si Chatsuki sa Facebook Page, Google account, at Telegram chat na pinayagan mo sa ilalim ng sarili mong pangalan.',
      'Hindi namin nakikita o sine-save ang mga password mo. Ang detalye ng booking ng customer (pangalan, mobile number, at napiling schedule) ay direktang napupunta sa sarili mong Google Sheet, Google Calendar, at Telegram alert channel.',
      'Pwedeng i-disconnect si Chatsuki kahit kailan sa Facebook Settings at sa Google Account mo. Para sa mga tanong, mag-email sa epimetheus.support@gmail.com.',
    ],
    termsParagraphs: [
      'Ang pilot setup ng Chatsuki ay ₱5,500 isang beses (₱2,750 deposit para magsimula, at ang natitirang ₱2,750 ay babayaran lang sa live walkthrough kapag nakita mo nang sumasagot ang bot sa Page mo). Ang regular setup ay ₱12,000.',
      'Kung ano lang ang nakasulat sa nakakonektang price sheet mo ang binabanggit ng bot, at hindi ito nagko-confirm ng booking hangga’t hindi ibinibigay ng customer ang pangalan, mobile number, at gustong schedule.',
      'Suporta at mga tanong: epimetheus.support@gmail.com.',
    ],
  },
  widget: {
    openLabel: 'Makipag-chat kay Chatsuki',
    closeLabel: 'Isara ang chat',
    dismissLabel: 'Isara ang pagbati',
    title: 'Chatsuki',
    onlineLabel: 'Online ngayon',
    greeting:
      'Kumusta, ako si Chatsuki, ang front desk ng site na ito. Magtanong ka tungkol sa presyo, paano ito gumagana, o paano simulan ang pilot.',
    chipsPrices: 'Magkano ang pilot?',
    chipsHow: 'Paano ito gumagana?',
    chipsRegular: 'Ano ang kasama sa regular plan?',
    chipsDeposit: 'Paano magbayad ng deposit?',
    chipsStart: 'Simulan ang pilot',
    leadCancelLabel: 'Kanselahin',
    inputPlaceholder: 'I-type ang mensahe mo…',
    inputLabel: 'Mensahe kay Chatsuki',
    sendLabel: 'Ipadala',
    capReached:
      'Marami na tayong napag-usapan sa chat na ito. Para sa iba pa, mag-email sa epimetheus.support@gmail.com o pindutin ang Simulan ang pilot at magse-set up tayo ng tawag.',
  },
  demoIdentity: {
    businessName: 'Kape Kalma Cafe (halimbawang negosyo)',
    email: 'sample@kapekalma.ph',
  },
};

export function getCopy(language: SiteLanguage): SiteCopy {
  return language === 'tl' ? TL_COPY : EN_COPY;
}

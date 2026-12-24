import {
  PILOT_BALANCE_PHP,
  PILOT_DEPOSIT_PHP,
  PILOT_PRICE_PHP,
  REGULAR_PRICE_PHP,
  SUPPORT_EMAIL,
  formatPeso,
} from '../lib/businessFacts';

export type SiteLanguage = 'en' | 'tl';

/* GT-272: the pricing card a visitor tapped, threaded into the login
   view so its copy quotes the plan they actually picked. */
export type LoginPlan = 'pilot' | 'deposit' | 'regular';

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
    valueLine: string;
    pendingBtn: string;
    probingBtn: string;
    errorOAuth: string;
    signInCancelled: string;
    signInExpired: string;
  };
  dashboard: {
    backToSite: string;
    logout: string;
    signOutHeading: string;
    signOutBody: string;
    signOutStayBtn: string;
    signOutConfirmBtn: string;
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
        savedNote: string;
      };
    };
    shareHeading: string;
    shareBody: string;
    sharePlaceholder: string;
    shareAria: string;
    pilotBadge: string;
    depositNote: string;
    confirmBtn: string;
    regularBadge: string;
    regularConfirmBtn: string;
    readyNote: string;
    incompletePrefix: string;
    incompleteSuffix: string;
    confirmedTitle: string;
    confirmedBodyPrefix: string;
    confirmedBodySuffix: string;
    setupInProgressTitle: string;
    setupInProgressBody: string;
    setupDeskLinkLabel: string;
    confirmPendingBody: string;
    profileReadyNote: string;
    confirmErrorNote: string;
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
      assistedSetupBadge: string;
      sessionError: string;
      errorBadge: string;
      nav: {
        bookings: string;
        priceSheet: string;
        connections: string;
        agentAccess: string;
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
        namePlaceholder: string;
        pricePlaceholder: string;
        unitPlaceholder: string;
        groupPlaceholder: string;
        sampleNote: string;
        sampleLoadBtn: string;
      };
      sandbox: {
        title: string;
        intro: string;
        toggleBtn: string;
        hideBtn: string;
        inputLabel: string;
        inputPlaceholder: string;
        sendBtn: string;
        sendingBtn: string;
        customerLabel: string;
        botLabel: string;
        errorMessage: string;
        retryBtn: string;
        emptySheetNote: string;
      };
      connections: {
        pillNotConnected: string;
        pillPendingWalkthrough: string;
        pillPendingVerification: string;
        pillLive: string;
        stepsHeading: string;
        stepSheetReady: string;
        stepWalkthrough: string;
        stepBotLive: string;
        walkthroughHelper: string;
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
        notSent: string;
        statusSelectLabel: string;
        notesLabel: string;
        needsAttentionHeading: string;
        needsAttentionRule: string;
        needsAttentionEmpty: string;
        confirmBtn: string;
        cancelBtn: string;
        cancelConfirmBtn: string;
        copyReminderBtn: string;
        reminderCopiedLabel: string;
        stripReceivedLabel: string;
        stripWaitingLabel: string;
        stripUpcomingLabel: string;
      };
      deskLink: {
        heading: string;
        body: string;
        copyLabel: string;
        copiedLabel: string;
        slugLabel: string;
        slugPlaceholder: string;
        slugSaveBtn: string;
        slugSuggestBtn: string;
        slugInvalidError: string;
        slugTakenError: string;
        slugSaveError: string;
        slugSavedNote: string;
        qrHeading: string;
        qrBody: string;
        qrPrintBtn: string;
        qrSlugNote: string;
      };
      agentApi: {
        heading: string;
        body: string;
        linkLabel: string;
        keysHeading: string;
        keysEmpty: string;
        labelLabel: string;
        labelPlaceholder: string;
        createBtn: string;
        createdHeading: string;
        createdWarning: string;
        copyLabel: string;
        copiedLabel: string;
        doneBtn: string;
        createdLabel: string;
        lastUsedLabel: string;
        neverUsedLabel: string;
        statusActiveLabel: string;
        statusRevokedLabel: string;
        revokeBtn: string;
        revokeConfirmBtn: string;
        cancelBtn: string;
        untitledKeyLabel: string;
        mcpHeading: string;
        mcpBody: string;
      };
      deposit: {
        heading: string;
        body: string;
        referenceLabel: string;
        referencePlaceholder: string;
        saveBtn: string;
        savedNote: string;
        awaitingLabel: string;
        paidLabel: string;
        saveError: string;
      };
      pipeline: {
        heading: string;
        leadsHeading: string;
        ordersHeading: string;
        leadsEmpty: string;
        ordersEmpty: string;
        statusSelectLabel: string;
        statusNew: string;
        statusConfirmed: string;
        statusFollowUp: string;
        statusNoShow: string;
        statusClosed: string;
        planPilot: string;
        planRegular: string;
        depositReferenceLabel: string;
        depositNone: string;
        depositAwaiting: string;
        depositPaidLabel: string;
        markDepositPaidBtn: string;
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
    chipsShowLabel: string;
    leadCancelLabel: string;
    inputPlaceholder: string;
    inputLabel: string;
    sendLabel: string;
    capReached: string;
    order: {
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
    menuLabel: 'Menu',
    primaryAria: 'Primary navigation',
    languageAria: 'Site language',
  },
  hero: {
    eyebrow: 'CONNECT ONCE, REPLY FOREVER',
    headline: 'Reply to every customer. Never lose a booking again.',
    subtext:
      "Chatsuki answers your business's Messenger for you. It quotes the prices from your own price sheet, collects the booking, and records it in your business dashboard, where every booking and lead lands in one place.",
    localLine: 'Even when the store is closed, someone still answers your customers.',
    audienceLine: 'Built for cafes, restaurants, salons, spas, shops, and clinics.',
    primaryCta: 'Start a pilot',
    secondaryCta: 'See the demo',
    setupCallNote: 'Your pilot begins with a short setup call.',
    pilotNote:
      `Pilot setup is ${formatPeso(PILOT_PRICE_PHP)} one time. Logging in is free, and you pay only when you confirm your pilot.`,
    trustItems: [
      'Accounts stay under your name',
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
      botConfirmed: 'Confirmed for Saturday, 3:00 PM. It is in your dashboard bookings.',
      customerLabel: 'Customer',
      botLabel: 'Chatsuki Bot',
      confirmedTitle: 'Marco Santos · Sat 3:00 PM',
      confirmedMeta: 'Sample booking · Confirmed',
      calendarLabel: 'Dashboard booking',
      calendarValue: 'Sat 3:00 PM · Barista Tasting Set (₱1,500)',
      sheetLabel: 'Booking record',
      sheetValue: 'Saved · 0917 555 0148',
      telegramChip: 'Bookings register',
      telegramValue: 'See it in your dashboard',
      reminderLine: 'Bookings and leads land in your dashboard',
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
    previewSubtitle: 'Messenger preview · Replies while you work',
    languageGroupAria: 'Demo reply language',
    customerLabel: 'Customer',
    botLabel: 'Chatsuki Bot',
    stepLabels: ['1. Name', '2. Mobile', '3. Schedule'],
    collectingStatus: 'Asking for full name first. Nothing is booked yet.',
    needMobileStatus: 'Name saved. Waiting for mobile number and schedule.',
    needScheduleStatus: 'Name and mobile saved. Waiting for preferred schedule.',
    confirmedStatus: 'All three given. Booking confirmed and saved to the dashboard.',
    syncHeading: 'Saved to your dashboard on confirmation',
    sheetSyncLabel: 'Booking record:',
    calendarSyncLabel: 'Dashboard booking:',
    telegramSyncLabel: 'Bookings register:',
    reminderSyncLabel: 'Dashboard note:',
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
      `Sign in to open your business dashboard: your price sheet, your bookings, and your leads in one place. Logging in is free, and you pay only when you confirm your ${formatPeso(PILOT_PRICE_PHP)} pilot.`,
    plans: {
      pilot: {
        eyebrow: 'Pilot dashboard access',
        heading: 'Log in with Google',
        subtitle:
          `Sign in to open your business dashboard: your price sheet, your bookings, and your leads in one place. Logging in is free, and you pay only when you confirm your ${formatPeso(PILOT_PRICE_PHP)} pilot.`,
      },
      deposit: {
        eyebrow: 'Reserve your pilot slot',
        heading: 'Log in with Google',
        subtitle:
          `Sign in to open your business dashboard: your price sheet, your bookings, and your leads in one place. Logging in is free. You picked the deposit: ${formatPeso(PILOT_DEPOSIT_PHP)} now to hold your pilot slot, and the remaining ${formatPeso(PILOT_BALANCE_PHP)} only at the live walkthrough, once you have seen the bot replying on your Page.`,
      },
      regular: {
        eyebrow: 'Regular setup access',
        heading: 'Log in with Google',
        subtitle:
          `Sign in to open your business dashboard: your price sheet, your bookings, and your leads in one place. Logging in is free, and you pay only when you confirm your ${formatPeso(REGULAR_PRICE_PHP)} regular setup.`,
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
      `Google sign-in is being activated for this site. Please check back shortly, or email ${SUPPORT_EMAIL} and we will set you up directly.`,
    valueLine:
      'Signing in opens your dashboard: your three connections, your price sheet, and the bookings and leads Chatsuki collects for you, all in one place.',
    pendingBtn: 'Opening Google sign-in...',
    probingBtn: 'Checking Google sign-in...',
    errorOAuth:
      `Google sign-in did not finish, so nothing was started. Try again with the button below, or email ${SUPPORT_EMAIL} and we will help you sign in.`,
    signInCancelled:
      `Sign-in was cancelled before it finished. You can try again below, go back to the site, or email ${SUPPORT_EMAIL} for help.`,
    signInExpired:
      `Your sign-in session expired before it finished. Try again with the button below, or email ${SUPPORT_EMAIL} for help.`,
  },
  dashboard: {
    backToSite: 'Back to site',
    logout: 'Log out',
    signOutHeading: 'Sign out of Chatsuki?',
    signOutBody:
      'You can sign in again with Google at any time to return to your business dashboard.',
    signOutStayBtn: 'Stay signed in',
    signOutConfirmBtn: 'Sign out',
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
        body: 'Completed together with the Chatsuki team during your setup. Your bookings and leads land in your dashboard.',
        connectBtn: 'Connect Google',
        disconnectBtn: 'Disconnect Google',
      },
      telegram: {
        title: '3. Telegram Alerts',
        body: 'Save your Telegram username and the Chatsuki team verifies it with you during setup. Bookings and leads appear in your dashboard.',
        inputLabel: 'Telegram username',
        connectBtn: 'Connect Telegram',
        disconnectBtn: 'Disconnect Telegram',
        savedNote: 'Saved. The Chatsuki team verifies this with you during setup.',
      },
    },
    shareHeading: 'Share your price list & hours',
    shareBody:
      'List your business hours, services, and prices here. We load everything into your bot.',
    sharePlaceholder: 'Example: Open daily 9 AM to 9 PM. List key items and prices...',
    shareAria: 'Price list and business hours',
    pilotBadge: `${formatPeso(PILOT_PRICE_PHP)} one-time pilot`,
    depositNote: `${formatPeso(PILOT_DEPOSIT_PHP)} deposit to start · ${formatPeso(PILOT_BALANCE_PHP)} balance due at the live walkthrough`,
    confirmBtn: `Confirm ${formatPeso(PILOT_PRICE_PHP)} pilot`,
    regularBadge: `${formatPeso(REGULAR_PRICE_PHP)} regular setup`,
    regularConfirmBtn: `Confirm ${formatPeso(REGULAR_PRICE_PHP)} regular setup`,
    readyNote: 'All 3 accounts connected. Ready to confirm.',
    incompletePrefix: 'Connect all 3 accounts above (',
    incompleteSuffix: '/3) to confirm your pilot.',
    confirmedTitle: 'Pilot request recorded',
    confirmedBodyPrefix: "We'll reach out to",
    confirmedBodySuffix:
      `with the ${formatPeso(PILOT_DEPOSIT_PHP)} deposit details and begin your setup. Questions? Email ${SUPPORT_EMAIL}.`,
    setupInProgressTitle: 'Setup in progress',
    setupInProgressBody:
      'Your pilot is confirmed, and the Chatsuki team is setting up your front desk now. Your web desk is live and usable today, so customers can already chat and send booking requests there while Messenger setup is pending.',
    setupDeskLinkLabel: 'Open your web desk',
    confirmPendingBody:
      'We saved your confirmation on your business profile, and the Chatsuki team completes the recording with you during setup. Your web desk is live and usable now while Messenger setup is pending.',
    profileReadyNote:
      'Your business profile is in place. Confirm to start your setup. Connections are finished together with the Chatsuki team during your walkthrough.',
    confirmErrorNote: 'We could not record your confirmation just now. Please try again.',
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
      assistedSetupBadge: 'Set up with the Chatsuki team',
      sessionError: 'We could not check your session. Please try again.',
      errorBadge: 'Connection error',
      nav: {
        bookings: 'Bookings',
        priceSheet: 'Price sheet',
        connections: 'Connections',
        agentAccess: 'AI Agent Access',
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
        namePlaceholder: 'Haircut & Wash',
        pricePlaceholder: '250',
        unitPlaceholder: 'per session',
        groupPlaceholder: 'Services',
        sampleNote:
          'These are examples to edit or remove. Load the sample menu to see how the sheet and the bot work, then replace each row with your own items.',
        sampleLoadBtn: 'Load sample menu',
      },
      sandbox: {
        title: 'Test your bot',
        intro:
          'This test answers from your saved price sheet, exactly as customers see it on the public desk. Save your price sheet edits first, then ask here to check the replies before customers do.',
        toggleBtn: 'Test your bot',
        hideBtn: 'Hide bot test',
        inputLabel: 'Ask as a customer',
        inputPlaceholder: 'Type a customer question...',
        sendBtn: 'Send',
        sendingBtn: 'Sending...',
        customerLabel: 'You',
        botLabel: 'Bot',
        errorMessage: 'The bot test could not answer just now. Please try again.',
        retryBtn: 'Retry',
        emptySheetNote:
          'Your price sheet is empty, so the bot has no prices to quote yet. Add items above, or load the sample menu first, then test again.',
      },
      connections: {
        pillNotConnected: 'Not Connected',
        pillPendingWalkthrough: 'Pending Walkthrough',
        pillPendingVerification: 'Pending verification',
        pillLive: 'Live',
        stepsHeading: 'Getting your bot live',
        stepSheetReady: 'Price sheet ready',
        stepWalkthrough: 'Walkthrough with the Chatsuki team',
        stepBotLive: 'Bot live on your Page',
        walkthroughHelper:
          'During the walkthrough, the Chatsuki team connects your Facebook Page together with you, checks that the bot replies on the Page, and the status then moves to Live.',
      },
      bookings: {
        heading: 'Bookings',
        empty: 'No bookings in this view yet. Bookings will appear here as they come in.',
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
        notSent: 'Not sent',
        statusSelectLabel: 'Booking status',
        notesLabel: 'Notes',
        needsAttentionHeading: 'Needs attention',
        needsAttentionRule:
          'Pending requests first, longest waiting first, then confirmed bookings coming up.',
        needsAttentionEmpty:
          'Nothing needs attention right now. New booking requests will appear here.',
        confirmBtn: 'Confirm',
        cancelBtn: 'Cancel',
        cancelConfirmBtn: 'Tap again to cancel',
        copyReminderBtn: 'Copy reminder',
        reminderCopiedLabel: 'Reminder copied',
        stripReceivedLabel: 'Received, last 7 days',
        stripWaitingLabel: 'Waiting',
        stripUpcomingLabel: 'Confirmed upcoming',
      },
      deskLink: {
        heading: 'Your web desk',
        body: 'Share this page with customers. They can chat with your front desk and send booking requests there, and the bookings land in the register below.',
        copyLabel: 'Copy link',
        copiedLabel: 'Copied',
        slugLabel: 'Short desk name (optional)',
        slugPlaceholder: 'kape-kalma',
        slugSaveBtn: 'Save desk name',
        slugSuggestBtn: 'Suggest from my business name',
        slugInvalidError:
          'Use 3 to 40 characters: lowercase letters, digits, and hyphens, starting and ending with a letter or digit.',
        slugTakenError: 'That desk name is already taken. Please pick another one.',
        slugSaveError: 'We could not save the desk name just now. Please try again.',
        slugSavedNote: 'Saved. Your desk link above now uses this name; the old link keeps working too.',
        qrHeading: 'Counter QR card',
        qrBody:
          'Print this card for your counter. Customers scan it to open your web desk, and the link is printed under the code for anyone who would rather type it.',
        qrPrintBtn: 'Print QR card',
        qrSlugNote: 'If you change your desk name, print a new card so the code matches.',
      },
      agentApi: {
        heading: 'Agent API and MCP',
        body: "Have your own AI agent? Create a key for it in the AI Agent Access tab, and it can read your availability, bookings, orders, and leads, and create booking requests, through the Agent API or the MCP connector. The key only ever sees your business's data.",
        linkLabel: 'Read the developer guide',
        keysHeading: 'Your keys',
        keysEmpty: 'No keys yet. Create one below to let your AI agent connect.',
        labelLabel: 'Key label (optional)',
        labelPlaceholder: 'e.g. My booking agent',
        createBtn: 'Create key',
        createdHeading: 'Your new key',
        createdWarning:
          'Copy this key now and keep it somewhere safe. It is shown only this once and cannot be shown again. If you lose it, revoke it here and create a new one.',
        copyLabel: 'Copy key',
        copiedLabel: 'Copied',
        doneBtn: 'Done',
        createdLabel: 'Created',
        lastUsedLabel: 'Last used',
        neverUsedLabel: 'Never used',
        statusActiveLabel: 'Active',
        statusRevokedLabel: 'Revoked',
        revokeBtn: 'Revoke',
        revokeConfirmBtn: 'Confirm revoke',
        cancelBtn: 'Cancel',
        untitledKeyLabel: 'Untitled key',
        mcpHeading: 'Connect with MCP',
        mcpBody:
          'The same key also unlocks the Chatsuki MCP connector. If your AI tool supports remote MCP servers with a custom Authorization header, connect it with a configuration like this, pasting your key where the placeholder is:',
      },
      deposit: {
        heading: 'Your pilot deposit',
        body: `Your pilot order is recorded. To hold your slot, pay the ${formatPeso(PILOT_DEPOSIT_PHP)} deposit to the account the Chatsuki team confirms with you during setup. After you pay, enter the payment reference number from your transfer below so the team can match it to your order.`,
        referenceLabel: 'Payment reference number',
        referencePlaceholder: 'e.g. the reference number on your transfer receipt',
        saveBtn: 'Save reference',
        savedNote: 'Reference saved. The team will match it to your payment.',
        awaitingLabel: 'Awaiting deposit',
        paidLabel: 'Deposit paid',
        saveError: 'We could not save the reference just now. Please try again.',
      },
      pipeline: {
        heading: 'Sales pipeline',
        leadsHeading: 'Site leads',
        ordersHeading: 'Setup orders',
        leadsEmpty: 'No site leads yet. New setup call requests will appear here.',
        ordersEmpty: 'No setup orders yet. Orders placed on the site will appear here.',
        statusSelectLabel: 'Pipeline status',
        statusNew: 'New',
        statusConfirmed: 'Booked / Confirmed',
        statusFollowUp: 'Follow-up',
        statusNoShow: 'No Show',
        statusClosed: 'Closed',
        planPilot: 'Pilot',
        planRegular: 'Regular',
        depositReferenceLabel: 'Payment reference',
        depositNone: 'None recorded yet',
        depositAwaiting: 'Awaiting deposit',
        depositPaidLabel: 'Deposit paid',
        markDepositPaidBtn: 'Mark deposit paid',
      },
    },
  },
  notFound: {
    heading: 'This page could not be found',
    body: 'The link may be old, or the page may have moved. Head back to the Chatsuki home page.',
    homeLabel: 'Back to site',
  },
  legal: {
    privacyTitle: 'Privacy Policy',
    termsTitle: 'Terms of Service',
    closeBtn: 'Close',
    privacyParagraphs: [
      'Chatsuki connects strictly to the Facebook Page, Google account, and Telegram chat you authorize under your own name. We never see or store your passwords.',
      'Your account, business profile, price sheet, leads, bookings, and connection details are stored in Supabase, the database service Chatsuki runs on. Customer chat messages are processed by Google’s Gemini API to generate the bot’s replies.',
      `You can disconnect Chatsuki anytime from your Facebook Settings and your Google Account. For questions, email ${SUPPORT_EMAIL}.`,
    ],
    termsParagraphs: [
      `The Chatsuki pilot setup is a ${formatPeso(PILOT_PRICE_PHP)} one-time service (${formatPeso(PILOT_DEPOSIT_PHP)} deposit to start, with the remaining ${formatPeso(PILOT_BALANCE_PHP)} balance due only at the live walkthrough when you see the bot answer on your Page). Regular setup is ${formatPeso(REGULAR_PRICE_PHP)}.`,
      'The bot quotes only what is written in your connected price sheet and does not confirm a booking until a customer provides their name, mobile number, and preferred schedule.',
      `Support and inquiries: ${SUPPORT_EMAIL}.`,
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
    chipsShowLabel: 'Show suggestions',
    leadCancelLabel: 'Cancel',
    inputPlaceholder: 'Type your message…',
    inputLabel: 'Message Chatsuki',
    sendLabel: 'Send',
    capReached:
      `We have covered a lot in this chat. For anything else, email ${SUPPORT_EMAIL} or tap Start a pilot and we will set up a call.`,
    order: {
      offer:
        `One more thing: you can place your setup order now, and the team will contact you to arrange the next step. The pilot setup is ${formatPeso(PILOT_PRICE_PHP)} one time in total: a ${formatPeso(PILOT_DEPOSIT_PHP)} deposit to start, and the remaining ${formatPeso(PILOT_BALANCE_PHP)} is due at the live walkthrough. Regular setup is ${formatPeso(REGULAR_PRICE_PHP)} one time. Which plan would you like? Tap Pilot or Regular below, or No thanks to finish here.`,
      pilotLabel: `Pilot: ${formatPeso(PILOT_PRICE_PHP)} one time`,
      regularLabel: `Regular: ${formatPeso(REGULAR_PRICE_PHP)} one time`,
      declineLabel: 'No thanks',
      planRetry: 'Please choose Pilot or Regular, or tap No thanks to finish without an order.',
      businessNamePrompt: 'What is the name of your business?',
      businessNameRetry: 'Please send the name of your business, so the order carries the right name.',
      reviewPilot:
        `Here is your order for {businessName}: Pilot setup, ${formatPeso(PILOT_PRICE_PHP)} one time in total, a ${formatPeso(PILOT_DEPOSIT_PHP)} deposit to start, and the remaining ${formatPeso(PILOT_BALANCE_PHP)} due at the live walkthrough. Confirm to record the order, and the team will contact you to arrange the next step.`,
      reviewRegular:
        `Here is your order for {businessName}: Regular setup, ${formatPeso(REGULAR_PRICE_PHP)} one time. Confirm to record the order, and the team will confirm the start steps with you.`,
      confirmLabel: 'Confirm order',
      cancelLabel: 'Cancel',
      confirmRetry: 'Please tap Confirm order to record it, or Cancel to finish without an order.',
      sent:
        'Your order is recorded. The Chatsuki team will contact you on your mobile number to arrange the next step. If you want to ask anything else in the meantime, just type it here.',
      notSent:
        `I could not record your order just now, so nothing was saved. Please email ${SUPPORT_EMAIL} and the team will take your order there.`,
    },
  },
  demoIdentity: {
    businessName: 'Kape Kalma Cafe (sample business)',
    email: 'sample@kapekalma.ph',
  },
};

/* GT-290: the site UI can no longer select Tagalog. The toggle was
   removed in GT-277 and App always initializes English and clears the
   legacy chatsuki_lang key since GT-287, so getCopy returns EN_COPY for
   any input. The SiteLanguage type stays because the in-site bot's
   Tagalog and Taglish mode still uses it. */
export function getCopy(language: SiteLanguage): SiteCopy {
  void language;
  return EN_COPY;
}

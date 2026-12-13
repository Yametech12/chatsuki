import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Send, X } from 'lucide-react';
import type { SiteCopy, SiteLanguage } from '../i18n/copy';
import {
  answerQuestion,
  buildLeadSummary,
  buildOrderOutcome,
  buildOrderReview,
  isOrderConfirmation,
  isOrderDecline,
  isValidMobile,
  leadCancelled,
  leadMobileRetry,
  leadPrompt,
  matchTopic,
  normalizeMobile,
  parseOrderChoice,
  type LeadData,
  type LeadStep,
  type OrderData,
  type OrderStep,
} from '../utils/siteBot';
import {
  buildReplyTimingSample,
  CHAT_SESSION_CAP,
  getBotReply,
  sendReplyTimingSample,
  type ChatTurn,
} from '../utils/chatClient';
import { deliverLead, canOfferOrder } from '../lib/leadDelivery';
import { deliverOrder } from '../lib/orderDelivery';
import {
  computePanelAnchor,
  PANEL_EDGE_PX,
  PANEL_SM_BREAKPOINT_PX,
  panelSizeForViewport,
} from '../lib/panelAnchor';

interface ChatWidgetProps {
  copy: SiteCopy['widget'];
  language: SiteLanguage;
  onStartPilot: () => void;
  // GT-302: no price sheet prop. The GT-234 wiring that let this public
  // widget answer from a signed-in owner's business sheet is removed;
  // the fallback only ever gives the published Chatsuki answers.
}

/*
  GT-233: the in-site front desk. A floating button carrying the owner
  brand mark (GT-237; with the same presence pulse as the hero bot
  avatar) opens a phone-style panel: on
  phones a bottom sheet over a scrim, on desktop a 380px panel anchored
  bottom right. A greeting bubble appears beside the button once per
  session, after the visitor scrolls past the first screen or twenty
  seconds pass (GT-243 timing fix, see the effect below); the panel
  never auto-opens.

  Answers come from the Gemini-backed /api/chat route; any failure falls
  back silently to the rule-based siteBot sheet (see chatClient). The
  Start a pilot path runs the product's own lead flow: full name, mobile,
  business type, preferred schedule. On completion the lead is delivered
  to the Supabase leads table when configured (GT-236); the closing
  summary reports the true outcome, sent to the team, or, when delivery
  is unavailable, plainly on device only with the support email.

  GT-238: presentation pass on the widget chrome only. The panel carries
  the surface hairline frame (GT-239: flat deep purple), the header
  avatar is the white bubble mark with the presence dot, same-role
  messages group with tighter spacing, visitor bubbles take the solid
  deep purple accent, and the
  composer reads as one control whose focus state follows .field-input
  (accent border, accent ring with a canvas gap). GT-342 W-01: on phones
  the greeting is a compact single-line chip docked under the header
  instead of a bubble beside the button, with a full 44px dismiss
  target. Behavior, copy, timing, and the lead flow are unchanged.

  GT-251: the mark inside the widget is alive (see AnimatedMark
  below): the floating button bobs gently. CSS only, reduced-motion
  safe.

  GT-276: the mark is the owner's cat-only cutout now (transparent,
  no disc, no white background). The avatar image fits with
  object-contain so the round launcher mask and the panel avatar
  never crop the cat's ears or whiskers.

  GT-277: the launcher IS the cat now (owner order, with his phone
  screenshot of the white circle still around it). The closed
  floating button carries no white circle, no ring, and no
  clipping mask: the transparent cutout sits bare in the same
  56px box, its only shadow a drop shadow that follows the cat's
  own silhouette, with a subtle hover brightness lift on the cat
  and the unchanged red presence dot at the cat's upper right.
  The panel header avatar is bare too (its white rounded holder
  is gone), matching the GT-276 footer treatment. The open state
  still shows the accent circle with the close X; that is a
  control, not the mark.

  GT-277 (Motion removal): the cat is also STILL now. The owner
  removed the nav Motion toggle and pinned the site to Calm, so
  the launcher no longer passes the bob prop to AnimatedMark.
  The bob keyframes stay in index.css and the prop stays on the
  component, so the motion can be restored by passing bob again;
  nothing was ripped out.

  GT-274: the widget mark is the owner's decided cat badge now (the
  same icon-192 asset). GT-251's wink patch is removed:
  its position and colors were measured on the retired bubble mark's
  purple eye, so on the badge it would sit in the wrong place with
  the wrong colors and read as a defect. The badge stays clean and
  static here apart from the bob; a separate owner order covers
  animating the chatbot from the new logo.
*/

/*
  GT-251/GT-274: the living mark. Inside the chat widget only, the
  raster brand mark gets one quiet CSS motion: a gentle bob on the
  floating button. The motion runs on transforms only and is gated
  to prefers-reduced-motion: no-preference, with the global reduce
  rule as the second lock. (The GT-251 wink patch that used to ride
  on the avatar was removed in GT-274; see the note above.)
  GT-277: the launcher no longer opts into the bob (the site is
  pinned to Calm); the mechanism stays for reversibility.
  GT-283: the launcher cat itself is animated now (owner order,
  with his screenshot of the static launcher: "animate that cat").
  The launcher renders the animated WebP built from the cat-only
  cutout (gentle bob, breathing scale, one blink, 2s loop, exported
  at 112px for the 56px button) instead of the static icon-192.
  This overrides the GT-277 Calm pin for the launcher cat ONLY:
  the panel header avatar stays static, the presence dot stays
  static (GT-280), and no other animation is introduced. Visitors
  who prefer reduced motion get the static cutout: the launcher
  passes animated only when the reducedMotion state (matchMedia,
  kept current by a change listener, GT-335 F-18) is false.
*/
/* GT-342 W-02: each versioned query param is the first 8 hex digits
   of the file sha256, computed from the file bytes, so a changed file
   gets a new URL and an unchanged file stays cached. */
const ANIMATED_CAT_SRC = '/brand/chat-cat-animated.webp?v=bcb9fccc';
/* GT-317: the animated WebP's own first frame, extracted at 112px
   (5.8 KB against the animation's 227 KB), painted by the launcher
   while the animation preloads. Same artwork, same box, so the swap
   is invisible. */
const STATIC_CAT_FRAME_SRC = '/brand/chat-cat-static.webp?v=3e1d91fc';

function AnimatedMark({
  className = '',
  imgClassName = '',
  bob = false,
  animated = false,
  preloadArmed = false,
}: {
  className?: string;
  imgClassName?: string;
  bob?: boolean;
  animated?: boolean;
  preloadArmed?: boolean;
}) {
  /*
    GT-317: when the animated mark is requested, the launcher first
    paints the static first frame and swaps in the animation only
    once it has fully loaded, so the launcher still ends up animated
    but first paint no longer carries the 227 KB. When animated is
    false (the panel avatar, and every reduced-motion visitor)
    nothing preloads and the static badge renders exactly as before.

    GT-335 F-22: the preload no longer starts on mount. It starts
    on the first launcher hover, focus, or tap, when the parent arms
    preloadArmed; before that, no request for the animated file goes
    out at all.
  */
  const [animReady, setAnimReady] = useState(false);
  useEffect(() => {
    if (!animated || !preloadArmed) return;
    let cancelled = false;
    const probe = new Image();
    probe.onload = () => {
      if (!cancelled) setAnimReady(true);
    };
    probe.src = ANIMATED_CAT_SRC;
    return () => {
      cancelled = true;
    };
  }, [animated, preloadArmed]);

  return (
    <span
      aria-hidden="true"
      className={`relative block ${bob ? 'mark-bob' : ''} ${className}`}
    >
      {animated && animReady ? (
        <img
          src={ANIMATED_CAT_SRC}
          alt=""
          width={112}
          height={112}
          draggable={false}
          className={`h-full w-full object-contain ${imgClassName}`}
        />
      ) : animated ? (
        <img
          src={STATIC_CAT_FRAME_SRC}
          alt=""
          width={112}
          height={112}
          draggable={false}
          className={`h-full w-full object-contain ${imgClassName}`}
        />
      ) : (
        <img
          src="/brand/icon-192.png?v=614599a3"
          alt=""
          width={192}
          height={192}
          draggable={false}
          className={`h-full w-full object-contain ${imgClassName}`}
        />
      )}
    </span>
  );
}

/*
  GT-280: the presence dot's pulse ring is gated off by the same
  Calm pin that stilled the launcher bob in GT-277 (the owner
  ordered full calm, and GT-279 found the pulse was the last
  running animation on the page). The red dot itself stays; only
  the ring render is withheld. Set PRESENCE_PULSE to true to
  restore the pulse; the keyframes stay in index.css.
*/
const PRESENCE_PULSE = false;

const GREETING_STORAGE_KEY = 'chatsuki_greeting_seen';

/*
  GT-313: the launcher drags anywhere on screen (owner order: in its
  fixed corner it covered the page's own connection button). Pointer
  events cover mouse and touch; a press that moves past the threshold
  is a drag and never opens the panel, while a plain click or tap
  still does. The spot is kept in a module variable, so it survives
  the landing and dashboard views switching for the rest of the
  session without any storage.

  GT-315: once the launcher has been dragged, the panel anchors to
  the launcher's current spot when it opens (see panelAnchor
  below and src/lib/panelAnchor.ts). A launcher that was never
  dragged keeps the panel's default docked position exactly.
*/
const LAUNCHER_SIZE_PX = 56;
const LAUNCHER_EDGE_PX = 8;
const LAUNCHER_DRAG_THRESHOLD_PX = 6;
/*
  GT-352 (A-351-10): the launcher can never park under the sticky
  header. The old clamp let y go to 8px, so the cat hid behind the
  opaque header (65px on phones and desktop, about 134px where the
  nav is two rows, 641-1080px) and was invisible and untappable
  until a reload. The floor is now the header height plus the edge:
  73px on phones and desktop, 142px in the two-row band.
*/
const LAUNCHER_MIN_TOP_PHONE_PX = 73;
const LAUNCHER_MIN_TOP_TABLET_PX = 142;

function launcherMinTopPx(viewportWidth: number): number {
  return viewportWidth >= 641 && viewportWidth < 1081
    ? LAUNCHER_MIN_TOP_TABLET_PX
    : LAUNCHER_MIN_TOP_PHONE_PX;
}

interface LauncherPos {
  x: number;
  y: number;
}

let sessionLauncherPos: LauncherPos | null = null;

function clampLauncherPos(x: number, y: number): LauncherPos {
  return {
    x: Math.min(
      Math.max(LAUNCHER_EDGE_PX, x),
      Math.max(
        LAUNCHER_EDGE_PX,
        window.innerWidth - LAUNCHER_SIZE_PX - LAUNCHER_EDGE_PX,
      ),
    ),
    y: Math.min(
      Math.max(launcherMinTopPx(window.innerWidth), y),
      Math.max(
        launcherMinTopPx(window.innerWidth),
        window.innerHeight - LAUNCHER_SIZE_PX - LAUNCHER_EDGE_PX,
      ),
    ),
  };
}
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
  const [chipsDismissed, setChipsDismissed] = useState(false);
  const [leadStep, setLeadStep] = useState<LeadStep | null>(null);
  const [leadData, setLeadData] = useState<LeadData>({});
  const [leadDone, setLeadDone] = useState(false);
  // GT-291: the setup order intake that follows a delivered lead.
  const [orderStep, setOrderStep] = useState<OrderStep | null>(null);
  const [orderData, setOrderData] = useState<OrderData>({});
  const [reducedMotion, setReducedMotion] = useState<boolean>(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  // GT-335 F-22: arms the animated cat preload on the first launcher
  // hover, focus, or tap. False until then, so no request for the
  // animated file goes out on a cold landing visit.
  const [catPreloadArmed, setCatPreloadArmed] = useState(false);
  const armCatPreload = () => setCatPreloadArmed(true);
  const interactedRef = useRef(false);
  // Improvement 17 (Mission 13, widget half): armed by sendText just
  // before the live reply request goes out, read by the render effect
  // below when the reply text lands. Null everywhere else, so the
  // scripted demo, the lead flow, and the order flow are never sampled.
  const pendingReplyTimingRef = useRef<{ t0: number } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  // GT-313: launcher drag state (null position = the default corner).
  const [launcherPos, setLauncherPos] = useState<LauncherPos | null>(
    sessionLauncherPos,
  );
  const [launcherDragging, setLauncherDragging] = useState(false);
  const launcherDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const launcherSuppressClickRef = useRef(false);
  // GT-315: live viewport size, so the panel anchor is computed
  // against the current window and recomputed on resize.
  const [viewportSize, setViewportSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 0,
    height: typeof window !== 'undefined' ? window.innerHeight : 0,
  }));
  // GT-352 (A-351-02): on-screen keyboard height in px, from the
  // visualViewport shrink (see the resize effect below). Zero when
  // no keyboard is open. The panel lifts above it so the composer
  // never hides behind the keyboard.
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  // GT-352 (A-351-07): the panel section, for the dialog focus move
  // on open and the focus trap.
  const panelRef = useRef<HTMLElement>(null);

  // Until the visitor interacts, the greeting follows the language toggle.
  useEffect(() => {
    if (!interactedRef.current) {
      setMessages([{ role: 'bot', text: copy.greeting }]);
    }
  }, [copy.greeting]);

  /*
    Improvement 17 (Mission 13, widget half): t1 is performance.now()
    when the first visible reply text renders. This effect runs after
    React commits the messages render, so a bot message appended by
    the live reply path is the render itself, not the request resolving
    and not the typing dots appearing. Clearing the ref first keeps
    one sample per reply even if the effect runs twice.
  */
  useEffect(() => {
    const pending = pendingReplyTimingRef.current;
    if (!pending) return;
    const last = messages[messages.length - 1];
    if (!last || last.role !== 'bot') return;
    pendingReplyTimingRef.current = null;
    const sample = buildReplyTimingSample(pending.t0, performance.now(), 'widget');
    void sendReplyTimingSample(sample);
  }, [messages]);

  // Greeting bubble: once per session. GT-243 timing fix: the bubble
  // no longer appears 1.2 seconds after load, where it landed on top of
  // the hero showcase and, when the visitor scrolled during its
  // appearance, over the demo instruments and the pricing figures.
  // GT-257 Phase 1: live tests at 375px still caught the bubble sitting
  // over the demo's step and status area, so the trigger is stricter
  // (a full viewport of scroll, or thirty idle seconds) and the bubble
  // now auto-dismisses after six seconds, so it can never stay parked
  // over the hero paragraph or the demo. The copy, the once-per-session
  // rule, and the dismiss and open behavior are unchanged.
  useEffect(() => {
    let seen = false;
    try {
      seen = window.sessionStorage.getItem(GREETING_STORAGE_KEY) === '1';
    } catch {
      seen = false;
    }
    if (seen) return;
    let shown = false;
    let autoDismiss: number | undefined;
    const show = () => {
      if (shown) return;
      shown = true;
      setGreetingVisible(true);
      autoDismiss = window.setTimeout(() => setGreetingVisible(false), 6000);
    };
    const onScroll = () => {
      if (window.scrollY >= window.innerHeight) show();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    const fallback = window.setTimeout(show, 30000);
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.clearTimeout(fallback);
      if (autoDismiss !== undefined) window.clearTimeout(autoDismiss);
    };
  }, []);

  // GT-335 F-18: the reduced-motion flag follows a mid-session
  // toggle, so a looping image stops when the visitor turns reduced
  // motion on (the launcher then renders the static mark) instead
  // of playing on until the next page load.
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (event: MediaQueryListEvent) =>
      setReducedMotion(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, sending, open]);

  /*
    GT-335 F-15: closing the panel returns focus to the launcher, so
    keyboard focus never drops to body. Every same-view close goes
    through here: Escape, the header close button, the mobile scrim,
    and the launcher itself. The leadDone start-pilot path keeps its
    own close (setOpen(false) then onStartPilot): the view changes to
    login there, so focus belongs to the new view, not the launcher.
  */
  const closePanel = () => {
    setOpen(false);
    launcherRef.current?.focus({ preventScroll: true });
  };

  /*
    GT-352 (A-351-07): the panel is a dialog, so Tab stays inside
    it. Without a trap, Tab escapes behind the scrim to the page
    underneath, which the visitor cannot see or reach while the
    sheet is open. Shift+Tab on the first control wraps to the
    last, Tab on the last wraps to the first. Shift+Tab from the
    panel container itself (where focus lands on touch open) also
    wraps to the last, so the trap holds before the visitor tabs
    onto a control.
  */
  const onPanelKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Tab') return;
    const panel = panelRef.current;
    if (!panel) return;
    const focusable = Array.from(
      panel.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      ),
    ).filter((el) => el.offsetParent !== null);
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closePanel();
    };
    document.addEventListener('keydown', onKey);
    /*
      GT-352 (A-351-07): focus moves into the dialog on open on
      every device, not only hover-capable ones. The panel section
      itself takes focus, so a keyboard user lands inside the dialog
      without popping the on-screen keyboard on touch. Hover-capable
      devices still land straight in the composer, ready to type,
      exactly as before.
    */
    panelRef.current?.focus({ preventScroll: true });
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      inputRef.current?.focus({ preventScroll: true });
    }
    return () => document.removeEventListener('keydown', onKey);
  }, [open ]);

  /*
    GT-352 (A-351-08): when a focused widget control unmounts
    mid-flow, focus drops to body and the keyboard user is stranded
    outside the dialog. Chips unmount on send, lead and order
    buttons unmount as the flow advances. Whenever the panel is open
    and focus has fallen to body after one of those steps, return it
    to the composer. Touch devices are exempt: focusing the input
    there would pop the on-screen keyboard after every chip tap.
  */
  useEffect(() => {
    if (!open) return;
    if (document.activeElement !== document.body) return;
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      return;
    }
    inputRef.current?.focus({ preventScroll: true });
  }, [chipsDismissed, leadStep, orderStep, leadDone, open]);

  /*
    GT-352 (improvement 9): tapping "See the demo" while the sheet
    is open closes the sheet. The landing dispatches a window event
    named exactly 'chatsuki:close-chat'; this listener closes the
    panel without moving focus, so the visitor lands on the demo
    they asked to see.
  */
  useEffect(() => {
    const onCloseChat = () => setOpen(false);
    window.addEventListener('chatsuki:close-chat', onCloseChat);
    return () => window.removeEventListener('chatsuki:close-chat', onCloseChat);
  }, []);

  // GT-313: keep a dragged launcher inside the viewport on resize.
  // GT-315: the same handler tracks the viewport size for the
  // panel anchor.
  // GT-352 (A-351-02, A-351-11): the handler also listens to
  // visualViewport resizes, so a toolbar show/hide that flips the
  // anchor half-decision recomputes the anchor instead of leaving
  // a parked launcher in the dead band, and an on-screen keyboard
  // is measured from the visualViewport shrink. The keyboard
  // threshold (150px) separates a keyboard from a toolbar flip:
  // on Android the layout viewport does not move when the keyboard
  // opens, so the shrink is the keyboard; on iOS the layout
  // viewport itself shrinks, so fixed bottom-anchored content
  // already sits above the keyboard and no offset is needed.
  useEffect(() => {
    const recompute = () => {
      setViewportSize({
        width: window.innerWidth,
        height: window.innerHeight,
      });
      const visual = window.visualViewport;
      if (visual) {
        const shrink = window.innerHeight - visual.height;
        setKeyboardHeight(shrink > 150 ? Math.round(shrink) : 0);
      } else {
        setKeyboardHeight(0);
      }
      setLauncherPos((pos) => {
        if (!pos) return pos;
        const next = clampLauncherPos(pos.x, pos.y);
        sessionLauncherPos = next;
        return next;
      });
    };
    window.addEventListener('resize', recompute);
    window.visualViewport?.addEventListener('resize', recompute);
    return () => {
      window.removeEventListener('resize', recompute);
      window.visualViewport?.removeEventListener('resize', recompute);
    };
  }, []);

  /*
    GT-313: launcher drag handlers. Pointer capture keeps the drag on
    the button even when the pointer moves fast, and the click that
    follows a real drag is swallowed once, so the panel never opens
    by accident at the end of a drag.

    GT-335 F-19 decision: drag stays pointer-only, with no keyboard
    reposition. Drag is non-essential: it only repositions the
    button, and opening the chat is a keyboard-reachable button, so
    a keyboard visitor loses nothing by not being able to drag it.

    GT-314: two live failures fixed. (1) The cat <img> inside the
    button is natively draggable, so the browser hijacked the gesture
    into an HTML5 image drag after the first move: it fired
    pointercancel, dropped the capture, and no further pointermove
    ever arrived, so the cat stayed in its corner (verified in a
    local CDP reproduction of the production build). The mark images
    now carry draggable={false} and the button swallows dragstart,
    so the gesture stays a pointer drag. (2) A pointercancel (an
    interrupted gesture, not a finished drag) also set the click
    suppression flag, so the visitor's next genuine click did
    nothing. Suppression is now set only on pointerup after a real
    drag; a cancel just clears the drag state.
  */
  const onLauncherPointerDown = (
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    /*
      GT-352 (A-351-09): the open-state X is a close button, not a
      drag handle. The old code let a close tap with finger jitter
      pass the 6px drag threshold, so the tap became a drag and the
      post-drag click suppression ate the close. While the panel is
      open no drag ever starts, so a close tap always closes.
    */
    if (open) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    launcherDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: rect.left,
      originY: rect.top,
      moved: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onLauncherPointerMove = (
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    const drag = launcherDragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < LAUNCHER_DRAG_THRESHOLD_PX) return;
    if (!drag.moved) {
      drag.moved = true;
      setLauncherDragging(true);
    }
    const next = clampLauncherPos(drag.originX + dx, drag.originY + dy);
    sessionLauncherPos = next;
    setLauncherPos(next);
  };

  // GT-314: shared teardown for the drag gesture. Returns the drag
  // record when this event ends the active gesture, else null.
  const takeLauncherDrag = (
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    const drag = launcherDragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return null;
    launcherDragRef.current = null;
    setLauncherDragging(false);
    return drag;
  };

  const onLauncherPointerUp = (
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    const drag = takeLauncherDrag(event);
    if (drag?.moved) launcherSuppressClickRef.current = true;
  };

  const onLauncherPointerCancel = (
    event: ReactPointerEvent<HTMLButtonElement>,
  ) => {
    // GT-314: a cancel means the browser interrupted the gesture;
    // it is not a finished drag, so the next click must still open
    // the panel on the first try.
    takeLauncherDrag(event);
  };

  const onLauncherClick = (event: ReactMouseEvent<HTMLButtonElement>) => {
    if (launcherSuppressClickRef.current) {
      launcherSuppressClickRef.current = false;
      return;
    }
    /*
      GT-352 (A-351-10): in-session reset. A double-click on the
      launcher parks it back in its default corner for the rest of
      the session (the clamp already keeps it out from under the
      header, so this is the escape hatch, not the recovery: the
      first click of the pair still toggles, the second resets the
      position and leaves the panel open at the default corner).
    */
    if (event.detail >= 2) {
      sessionLauncherPos = null;
      setLauncherPos(null);
      if (!open) openPanel();
      return;
    }
    if (open) {
      closePanel();
    } else {
      openPanel();
    }
  };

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
    setOrderStep(null);
    setOrderData({});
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
      const delivery = await deliverLead(next, language);
      pushBot(buildLeadSummary(next, language, delivery));
      // GT-291: with the lead delivered, offer the setup order. The
      // order flow reuses this lead's name, mobile, and business type;
      // leadDone stays false until the order resolves or is declined,
      // so the footer shows the order controls instead of the chips.
      // GT-302: the offer is gated on the delivery outcome. When the
      // lead was not sent, the flow ends exactly like the plain lead
      // path (summary, then leadDone) with no order offer.
      if (canOfferOrder(delivery)) {
        setOrderData({});
        setOrderStep('plan');
        pushBot(copy.order.offer);
      } else {
        setLeadDone(true);
      }
    }
  };

  /*
    GT-291: declining the order ends the flow exactly as the plain lead
    path ends today: no extra bot copy, the lead summary stays the last
    word, and the footer returns to the leadDone state.
  */
  const endOrderDeclined = () => {
    setOrderStep(null);
    setOrderData({});
    setLeadDone(true);
  };

  const confirmOrder = async (order: OrderData) => {
    /*
      GT-308: when a Supabase session exists, the order carries
      the signed-in user's id (the insert then runs under the
      authenticated role and the 017 owner policy), so the order
      shows up in that owner's own deposit panel. Signed out, the
      flow is exactly as before and no owner_id is sent.
    */
    let ownerId: string | null = null;
    /* GT-317: the client loads lazily here, at order time, so the
       widget chunk ships without supabase-js (the same treatment
       leadDelivery and orderDelivery give their default client). */
    const { supabaseClient } = await import('../lib/supabaseClient');
    if (supabaseClient) {
      try {
        const { data } = await supabaseClient.auth.getSession();
        ownerId = data.session?.user.id ?? null;
      } catch {
        ownerId = null;
      }
    }
    const delivery = await deliverOrder(leadData, order, undefined, ownerId);
    pushBot(buildOrderOutcome(copy.order, delivery));
    setOrderStep(null);
    setLeadDone(true);
  };

  const handleOrderAnswer = async (text: string) => {
    if (!orderStep) return;

    if (orderStep === 'plan') {
      const choice = parseOrderChoice(text);
      if (choice === 'decline') {
        endOrderDeclined();
        return;
      }
      if (!choice) {
        pushBot(copy.order.planRetry);
        return;
      }
      const next: OrderData = { ...orderData, plan: choice };
      setOrderData(next);
      setOrderStep('businessName');
      pushBot(copy.order.businessNamePrompt);
      return;
    }

    if (orderStep === 'businessName') {
      if (isOrderDecline(text)) {
        endOrderDeclined();
        return;
      }
      const businessName = text.trim();
      if (businessName.length < 2) {
        pushBot(copy.order.businessNameRetry);
        return;
      }
      const next: OrderData = { ...orderData, businessName };
      setOrderData(next);
      setOrderStep('review');
      pushBot(buildOrderReview(copy.order, next));
      return;
    }

    // review step
    if (isOrderConfirmation(text)) {
      await confirmOrder(orderData);
      return;
    }
    if (isOrderDecline(text)) {
      endOrderDeclined();
      return;
    }
    pushBot(copy.order.confirmRetry);
  };

  const sendText = async (raw: string) => {
    const text = raw.trim();
    if (!text || sending) return;
    interactedRef.current = true;
    setChipsDismissed(true);
    markGreetingSeen();
    setMessages((current) => [...current, { role: 'user', text }]);

    if (leadStep) {
      await handleLeadAnswer(text);
      return;
    }
    if (orderStep) {
      await handleOrderAnswer(text);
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
    // Improvement 17: t0 is performance.now() at send, just before
    // the live reply request goes out. The render effect above takes
    // t1 when the reply text renders.
    pendingReplyTimingRef.current = { t0: performance.now() };
    const startedAt = Date.now();
    const { text: reply } = await getBotReply(history, language, undefined);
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

  /*
    GT-285: the suggestion chips are full questions now (owner order,
    with his phone screenshot of the open panel: "add suggestions to
    that"). The old short action labels (Prices, How it works, Who it
    is for, Start a pilot) became four tappable questions, each sent
    through the same sendText path as a typed message. They sit above
    the composer (fixed placement, never scrolls away or overlaps the
    composer) and disappear for the rest of the session once the
    visitor sends anything, by chip or by typing (chipsDismissed,
    set at the top of sendText). No animation on the chips.
  */
  const suggestionChips: Array<{ label: string; action: () => void }> = [
    { label: copy.chipsPrices, action: () => void sendText(copy.chipsPrices) },
    { label: copy.chipsHow, action: () => void sendText(copy.chipsHow) },
    { label: copy.chipsRegular, action: () => void sendText(copy.chipsRegular) },
    { label: copy.chipsDeposit, action: () => void sendText(copy.chipsDeposit) },
    // GT-352 (improvement 3): Start a pilot sits with the questions
    // up front, so the ready visitor starts from inside the chat
    // instead of finishing a 4-step lead flow or scrolling to
    // pricing. It starts the lead flow directly; it never goes
    // through sendText, so it does not count toward the session cap.
    { label: copy.chipsStart, action: () => beginLead() },
  ];

  /*
    GT-315: the panel anchor. Null while the launcher sits at its
    default corner (never dragged), so the panel keeps its docked
    classes and opens exactly as before. After a drag, the panel
    opens adjacent to the launcher's current spot, clamped fully
    inside the viewport; the inline left and top override the
    docked right and bottom classes (with a width and height set,
    top and left win), while the panel's own width and height
    classes stay in charge of its size.
  */
  const panelSize = panelSizeForViewport(
    viewportSize.width,
    viewportSize.height,
  );
  const panelAnchor =
    open && launcherPos
      ? computePanelAnchor({
          launcherX: launcherPos.x,
          launcherY: launcherPos.y,
          launcherSize: LAUNCHER_SIZE_PX,
          viewportWidth: viewportSize.width,
          viewportHeight: viewportSize.height,
          panelWidth: panelSize.width,
          panelHeight: panelSize.height,
        })
      : null;

  /*
    GT-352 (A-351-02, NA4): the inline panel style. The classes
    carry the docked geometry (12px bottom gap, height
    min(560px, 78dvh) on phones and desktop alike); the anchor
    carries the dragged geometry. When the on-screen keyboard is
    open, the panel lifts above it: the docked panel gets a bottom
    of keyboard height plus the 12px gap, and either state gets its
    height cut so the composer stays above the keyboard, with a
    200px floor so the panel stays usable on short screens.
  */
  const panelInlineStyle: CSSProperties | undefined = (() => {
    const style: CSSProperties = {};
    if (panelAnchor) {
      style.left = panelAnchor.left;
      style.top = panelAnchor.top;
      /*
        GT-329: on phones the docked panel is a full-bleed
        bottom sheet (inset-x-0); an anchored panel keeps
        the 12px right margin the anchor math assumes, so
        its width stays viewport minus both margins.
      */
      if (viewportSize.width < PANEL_SM_BREAKPOINT_PX) {
        style.right = PANEL_EDGE_PX;
      }
    }
    if (keyboardHeight > 0) {
      const top = panelAnchor
        ? panelAnchor.top
        : viewportSize.height - PANEL_EDGE_PX - panelSize.height;
      style.height = Math.max(
        200,
        Math.min(
          panelSize.height,
          viewportSize.height - keyboardHeight - PANEL_EDGE_PX - top,
        ),
      );
      if (!panelAnchor) {
        style.bottom = keyboardHeight + PANEL_EDGE_PX;
      }
    }
    return Object.keys(style).length > 0 ? style : undefined;
  })();

  // GT-342 W-01: phones are 640px and under. The greeting renders as
  // the compact chip docked under the header there; wider screens keep
  // the bubble beside the launcher.
  const isPhoneViewport =
    viewportSize.width > 0 && viewportSize.width <= 640;

  return (
    <>
      {/* Greeting bubble, once per session. GT-342 W-01: on phones it is
          a compact single-line chip docked just under the sticky header
          (top 65px, the header height), so it stays clear of the demo
          answer, the Pilot feature list, and the FAQ items, which all sit
          lower in the viewport at every section scroll. On wider screens
          it stays the bubble beside the launcher. The 6-second
          auto-dismiss, the once-per-session rule, and the open and
          dismiss actions are unchanged. The greeting text is
          pointer-transparent so a tap anywhere on the chip reaches the
          open action (the text element intercepted taps in the old
          bubble too). The inline bottom:auto keeps
          the short-viewport compaction rule in index.css (which sets
          bottom:84px) from stretching the chip on short phones. */}
      {greetingVisible && !open && (
        <div
          className={
            isPhoneViewport
              ? 'chat-greeting bubble-in fixed right-4 top-[65px] z-40 flex h-11 w-[min(14rem,calc(100vw-2rem))] items-center rounded-full border border-line bg-card p-0 pl-4 pr-12 shadow-card'
              : 'chat-greeting bubble-in fixed bottom-25 right-4 z-40 w-[min(15rem,calc(100vw-7rem))] rounded-2xl rounded-br-sm border border-line bg-card p-3.5 pr-13 shadow-card sm:bottom-24 sm:right-5 sm:w-auto sm:max-w-[260px] sm:p-4 sm:pr-13'
          }
          style={isPhoneViewport ? { bottom: 'auto' } : undefined}
        >
          <button
            type="button"
            onClick={openPanel}
            className="absolute inset-0 rounded-2xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            aria-label={copy.openLabel}
          />
          <p
            className={`pointer-events-none relative text-sm leading-snug text-ink ${
              isPhoneViewport ? 'min-w-0 truncate' : ''
            }`}
          >
            {copy.greeting}
          </p>
          <button
            type="button"
            onClick={markGreetingSeen}
            aria-label={copy.dismissLabel}
            className={`absolute z-10 inline-flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-canvas hover:text-ink active:scale-[0.95] transition-[background-color,color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              isPhoneViewport ? 'right-1 top-1/2 -translate-y-1/2' : 'right-0.5 top-0.5'
            }`}
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Floating front desk button. GT-313: draggable anywhere on
          screen (see the GT-313 note above); the default corner
          classes apply only until the visitor first drags it. */}
      <button
        type="button"
        ref={launcherRef}
        onClick={onLauncherClick}
        onPointerDown={(event) => {
          armCatPreload();
          onLauncherPointerDown(event);
        }}
        onPointerMove={onLauncherPointerMove}
        onPointerUp={onLauncherPointerUp}
        onPointerCancel={onLauncherPointerCancel}
        onMouseEnter={armCatPreload}
        onFocus={armCatPreload}
        onDragStart={(event) => event.preventDefault()}
        style={
          launcherPos
            ? { left: launcherPos.x, top: launcherPos.y }
            : undefined
        }
        aria-label={open ? copy.closeLabel : copy.openLabel}
        aria-expanded={open}
        className={`fixed z-50 inline-flex h-14 w-14 touch-none select-none items-center justify-center transition-[filter,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas ${
          launcherPos ? '' : 'bottom-[max(2rem,calc(env(safe-area-inset-bottom)+1.25rem))] right-4 sm:right-5'
        } ${
          launcherDragging
            ? ''
            : 'active:translate-y-[1px] active:scale-[0.97]'
        } ${
          open
            ? 'rounded-full bg-accent text-white shadow-[0_18px_44px_-10px_rgba(28,27,24,0.28),0_10px_32px_-8px_rgba(28,27,24,0.30)] hover:bg-accent-hover'
            : 'bg-transparent hover:brightness-[1.05]'
        }`}
      >
        {open ? (
          <X className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <span className="block h-full w-full p-1">
            <AnimatedMark
              animated={!reducedMotion}
              preloadArmed={catPreloadArmed}
              className="h-full w-full"
              imgClassName="drop-shadow-[0_10px_14px_rgba(28,27,24,0.35)]"
            />
          </span>
        )}
        {!open && (
          <span
            aria-hidden="true"
            className="absolute right-0.5 top-0.5 inline-flex rounded-full"
            style={{ boxShadow: '0 0 0 2px var(--color-canvas)' }}
          >
            <span className="pulse-dot">
              {PRESENCE_PULSE && <span className="pulse-ring" />}
            </span>
          </span>
        )}
      </button>

      {/* Mobile scrim. GT-352 (A-351-15): the scrim now runs up to
          the lg breakpoint, so at tablet widths the block over the
          demo is signaled instead of looking usable while its Send
          button sits under the panel. */}
      {open && (
        <button
          type="button"
          aria-hidden="true"
          tabIndex={-1}
          onClick={closePanel}
          className="fixed inset-0 z-40 bg-brand-deep/50 cursor-default lg:hidden"
        />
      )}

      {/* Chat panel: bottom sheet on phones, anchored panel on desktop.
          GT-315: after the launcher is dragged, the inline anchor
          below moves the panel next to the cat instead.
          GT-352 (A-351-07): the panel is a dialog now (role, modal,
          focus trap), so keyboard focus cannot escape behind the
          scrim. GT-352 (NA4): the phone panel floats 12px off the
          bottom edge at height min(560px, 78dvh), the desktop
          panel's exact numbers. GT-352 (A-351-15, A-351-16): below
          the xl breakpoint the panel docks left, clear of the demo
          Send button and the preview controls on the right. */}
      {open && (
        <section
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={copy.title}
          tabIndex={-1}
          onKeyDown={onPanelKeyDown}
          style={panelInlineStyle}
          className="chat-panel bubble-in border-gradient-hairline border-gradient-hairline-surface fixed z-50 inset-x-0 bottom-3 flex h-[min(560px,78dvh)] flex-col overflow-hidden rounded-3xl max-sm:rounded-b-none bg-surface shadow-modal max-sm:pb-[env(safe-area-inset-bottom)] sm:left-5 sm:right-auto sm:bottom-24 sm:h-[560px] sm:max-h-[78dvh] sm:w-[380px] xl:left-auto xl:right-5"
        >
          <header className="flex items-center gap-3 border-b border-line px-4 py-3 shadow-[inset_0_1px_0_rgba(248,249,253,0.06)]">
            <span className="relative inline-flex h-11 w-11 shrink-0">
              <AnimatedMark className="h-full w-full" />
              <span
                aria-hidden="true"
                className="absolute -bottom-1 -right-1 inline-flex rounded-full"
                style={{ boxShadow: '0 0 0 2px var(--color-surface)' }}
              >
                <span className="pulse-dot">
                  {PRESENCE_PULSE && <span className="pulse-ring" />}
                </span>
              </span>
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold leading-snug tracking-[-0.01em] text-ink">{copy.title}</p>
              <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium leading-snug text-muted">
                <span aria-hidden="true" className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                {copy.onlineLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={closePanel}
              aria-label={copy.closeLabel}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted hover:bg-card hover:text-ink active:scale-[0.95] transition-[background-color,color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <X className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </header>

          <div
            ref={scrollRef}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3.5 py-3"
            aria-live="polite"
          >
            {messages.map((message, index) => {
              const grouped =
                index > 0 && messages[index - 1].role === message.role;
              return (
                <div
                  key={index}
                  className={`bubble-in flex ${message.role === 'user' ? 'justify-end' : 'justify-start'} ${
                    index === 0 ? '' : grouped ? 'mt-1.5' : 'mt-3.5'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-[1.55] ${
                      message.role === 'user'
                        ? 'rounded-br-sm bg-accent text-white shadow-[0_10px_24px_-10px_rgba(28,27,24,0.35)]'
                        : 'rounded-bl-sm border border-line bg-canvas text-ink shadow-[0_6px_18px_-10px_rgba(28,27,24,0.14)]'
                    }`}
                  >
                    {message.text}
                  </div>
                </div>
              );
            })}
            {sending && (
              <div className="mt-3.5 flex justify-start" aria-hidden="true">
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
                  className="min-h-[44px] rounded-full border border-line bg-card px-4 py-2 text-xs font-semibold text-muted hover:border-accent/45 hover:bg-surface hover:text-ink active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {copy.leadCancelLabel}
                </button>
              </div>
            ) : orderStep ? (
              <div className="mb-3 flex flex-wrap gap-2">
                {orderStep === 'plan' && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleOrderAnswer('Pilot')}
                      className="min-h-[44px] rounded-full border border-accent/45 bg-card px-4 py-2 text-sm font-semibold text-ink hover:border-accent hover:bg-surface active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      {copy.order.pilotLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleOrderAnswer('Regular')}
                      className="min-h-[44px] rounded-full border border-accent/45 bg-card px-4 py-2 text-sm font-semibold text-ink hover:border-accent hover:bg-surface active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      {copy.order.regularLabel}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleOrderAnswer(copy.order.declineLabel)}
                      className="min-h-[44px] rounded-full border border-line bg-card px-4 py-2 text-sm font-semibold text-muted hover:border-accent/45 hover:bg-surface hover:text-ink active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      {copy.order.declineLabel}
                    </button>
                  </>
                )}
                {orderStep === 'businessName' && (
                  <button
                    type="button"
                    onClick={endOrderDeclined}
                    className="min-h-[44px] rounded-full border border-line bg-card px-4 py-2 text-xs font-semibold text-muted hover:border-accent/45 hover:bg-surface hover:text-ink active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {copy.order.cancelLabel}
                  </button>
                )}
                {orderStep === 'review' && (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleOrderAnswer(copy.order.confirmLabel)}
                      className="btn-primary min-h-[44px] px-5 py-2 text-sm"
                    >
                      {copy.order.confirmLabel}
                    </button>
                    <button
                      type="button"
                      onClick={endOrderDeclined}
                      className="min-h-[44px] rounded-full border border-line bg-card px-4 py-2 text-sm font-semibold text-muted hover:border-accent/45 hover:bg-surface hover:text-ink active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      {copy.order.cancelLabel}
                    </button>
                  </>
                )}
              </div>
            ) : leadDone ? (
              <div className="mb-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onStartPilot();
                  }}
                  className="btn-primary min-h-[44px] px-5 py-2 text-sm"
                >
                  {copy.chipsStart}
                </button>
              </div>
            ) : !chipsDismissed ? (
              <div className="chat-chips mb-3 flex flex-wrap gap-2">
                {suggestionChips.map((chip) => (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={chip.action}
                    className="min-h-[44px] rounded-full border border-accent/45 bg-card px-4 py-2 text-sm font-semibold text-ink hover:border-accent hover:bg-surface active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {chip.label}
                  </button>
                ))}
              </div>
            ) : (
              // GT-352 (improvement 11): the chips come back. They
              // still dismiss after the first send, as before, but a
              // restore button brings them back instead of a reload,
              // so the second and third questions stay one tap each.
              <div className="mb-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setChipsDismissed(false)}
                  className="min-h-[44px] rounded-full border border-line bg-card px-4 py-2 text-sm font-semibold text-muted hover:border-accent/45 hover:bg-surface hover:text-ink active:scale-[0.98] transition-[background-color,border-color,color,transform] duration-state ease-press cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  {copy.chipsShowLabel}
                </button>
              </div>
            )}

            {/* One designed control: the shell carries the border and
                the focus state (accent border plus accent ring with a
                canvas gap, the same ring pattern as .btn-primary),
                the field itself is borderless inside it,
                and the send action sits in the same pill. The send
                button keeps .btn-primary, so its disabled state (flat
                card fill, muted icon, not-allowed cursor) stays clearly
                distinct from the enabled solid accent state. */}
            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-1.5 rounded-[1.375rem] border border-field bg-canvas p-1.5 transition-[border-color,box-shadow] duration-state ease-press focus-within:border-accent focus-within:shadow-[0_0_0_2px_var(--color-canvas),0_0_0_4px_var(--color-accent)]"
            >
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
                enterKeyHint="send"
                className="min-h-[44px] min-w-0 flex-1 bg-transparent px-3 text-base text-ink placeholder:text-muted focus:outline-none"
              />
              <button
                type="submit"
                disabled={sending || input.trim().length === 0}
                aria-label={copy.sendLabel}
                className="btn-primary inline-flex h-12 w-12 shrink-0 items-center justify-center p-0"
              >
                <Send className="h-[18px] w-[18px]" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </form>
          </div>
        </section>
      )}
    </>
  );
}

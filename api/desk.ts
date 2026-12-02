/*
  GT-264: the free channel-shift web desk endpoint.

  POST /api/desk  { business: "<business id>", messages: [{ role, text }], lang }
  Returns { reply }.

  This is the per-business sibling of POST /api/chat. The website widget
  answers as Chatsuki's own desk from the house sheet; this endpoint
  answers as ONE named business's front desk, grounded on that
  business's own price sheet through the shared core in api/chat.ts
  (generateGroundedReply with businessId, the GT-261 persona framing).
  A business with no published sheet answers under NO_SHEET_PRICE_BLOCK:
  no prices, ever, and never Chatsuki's prices. An unknown business id
  returns a clean 404 and the model is never called.

  The public identifier is the businesses row id (a UUID). The schema
  has no slug column, and the id is unguessable and already the key
  every other table uses, so no slug migration is added.

  GET /api/desk?business=<id> returns { name } for the desk page heading,
  or the same 404. It exposes the business display name only.

  Guards mirror the widget handler: POST only for chat, 500 characters
  per message and last 12 messages of history (sanitizeMessages), a
  best-effort in-memory per-IP throttle (10 requests per minute), and
  the widget's 30 user-message session cap (CHAT_SESSION_CAP in
  src/utils/chatClient.ts), enforced here on the raw payload.
*/

import {
  generateGroundedReply,
  pruneThrottleHits,
  sanitizeMessages,
  fetchWithTimeout,
  SHEET_TIMEOUT_MS,
  type FetchLike,
} from './chat.js';

declare const process: { env: Record<string, string | undefined> };

interface DeskRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

interface DeskResponse {
  status: (code: number) => DeskResponse;
  json: (body: unknown) => void;
}

const THROTTLE_WINDOW_MS = 60_000;
const THROTTLE_MAX = 10;
const SESSION_USER_CAP = 30;
const IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

const hits = new Map<string, number[]>();

/*
  GT-290 B1: same expired entry pruning as api/chat.ts (see
  pruneThrottleHits there). Entries for IPs that never return are
  deleted once their timestamps are all outside the window, instead
  of staying in the map for the life of the instance. Throttle
  semantics are unchanged.
*/
const PRUNE_THRESHOLD = 256;

export function throttleEntryCountForTest(): number {
  return hits.size + getHits.size;
}

export function pruneThrottleForTest(now: number): void {
  pruneThrottleHits(hits, now);
  pruneThrottleHits(getHits, now);
}

function checkThrottle(map: Map<string, number[]>, ip: string, now: number): boolean {
  if (map.size > PRUNE_THRESHOLD) {
    pruneThrottleHits(map, now);
  }
  const recent = (map.get(ip) ?? []).filter((t) => now - t < THROTTLE_WINDOW_MS);
  recent.push(now);
  map.set(ip, recent);
  return recent.length > THROTTLE_MAX;
}

function isThrottled(ip: string, now: number): boolean {
  return checkThrottle(hits, ip, now);
}

/*
  GT-290 B1: the GET name lookup gets its own throttle map. It was
  the one unthrottled path in this file and costs one Supabase REST
  call per request, so an unauthenticated loop could burn function
  and database quota with nothing but repeated requests. It uses a
  separate map so a page load never consumes the chat budget for the
  same IP, and chat traffic never blocks the page heading lookup.
*/
const getHits = new Map<string, number[]>();

function isGetThrottled(ip: string, now: number): boolean {
  return checkThrottle(getHits, ip, now);
}

/*
  GT-264: the tl variants below are Taglish, matching the shared
  core's replyLanguageLine rule (owner order: Tagalog mode replies in
  the natural Tagalog and English mix, never formal pure Tagalog).
*/
const BUSY_REPLY = {
  en: 'We are answering a few customers at once right now. Please give us a few seconds and ask again.',
  tl: 'Busy lang kami ngayon, maraming sinasagot sabay-sabay. Wait lang ng ilang segundo tapos magtanong ulit.',
} as const;

const SESSION_FULL_REPLY = {
  en: 'This chat session has reached its limit. Please refresh the page to start a new conversation.',
  tl: 'Na-reach na ng chat session na ito ang limit niya. I-refresh lang ang page para mag-start ng bagong conversation.',
} as const;

export interface BusinessIdentity {
  id: string;
  name: string;
}

/*
  Existence and display name for one business id, read with the service
  role key. Returns null on any gap (not configured, fetch error, no
  such row): the endpoint treats every gap as "no such business" and
  answers 404 rather than guessing.
*/
export async function loadBusinessIdentity(
  env: Record<string, string | undefined>,
  fetchFn: FetchLike,
  businessId: string,
): Promise<BusinessIdentity | null> {
  const base = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!base || !key || !businessId) return null;
  const headers = { apikey: key, Authorization: `Bearer ${key}` };
  try {
    const res = await fetchWithTimeout(
      `${base}/rest/v1/businesses?select=id,name&id=eq.${encodeURIComponent(businessId)}&limit=1`,
      { headers },
      SHEET_TIMEOUT_MS,
      fetchFn,
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as Array<{ id?: unknown; name?: unknown }> | null;
    const first = Array.isArray(rows) ? rows[0] : undefined;
    if (!first || typeof first.id !== 'string') return null;
    const name =
      typeof first.name === 'string' && first.name.trim()
        ? first.name.trim()
        : 'this business';
    return { id: first.id, name };
  } catch {
    return null;
  }
}

export interface DeskHandlerDeps {
  fetchFn?: FetchLike;
  env?: Record<string, string | undefined>;
  now?: () => number;
}

/*
  Factory handler, same test seam as createChatHandler: tests inject a
  fetch and an environment and drive the whole endpoint in-process.
*/
export function createDeskHandler(deps: DeskHandlerDeps = {}) {
  const fetchFn: FetchLike = deps.fetchFn ?? (fetch as unknown as FetchLike);
  const env = deps.env ?? process.env;
  const now = deps.now ?? Date.now;

  return async function handler(req: DeskRequest, res: DeskResponse) {
    if (req.method === 'GET') {
      const forwardedGet = req.headers['x-forwarded-for'];
      const getIp =
        (Array.isArray(forwardedGet) ? forwardedGet[0] : forwardedGet)
          ?.split(',')[0]
          ?.trim() || 'unknown';
      if (isGetThrottled(getIp, now())) {
        res.status(429).json({ error: 'rate_limited' });
        return;
      }
      const raw = req.query?.business;
      const identifier = (Array.isArray(raw) ? raw[0] : raw)?.trim() ?? '';
      if (!IDENTIFIER_PATTERN.test(identifier)) {
        res.status(404).json({ error: 'business_not_found' });
        return;
      }
      const identity = await loadBusinessIdentity(env, fetchFn, identifier);
      if (!identity) {
        res.status(404).json({ error: 'business_not_found' });
        return;
      }
      res.status(200).json({ name: identity.name });
      return;
    }

    if (req.method !== 'POST') {
      res.status(405).json({ error: 'method_not_allowed' });
      return;
    }

    let body: unknown = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = null;
      }
    }
    const record = (body ?? {}) as {
      business?: unknown;
      messages?: unknown;
      lang?: unknown;
    };
    const lang = record.lang === 'tl' ? 'tl' : 'en';

    const forwarded = req.headers['x-forwarded-for'];
    const ip =
      (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() ||
      'unknown';
    if (isThrottled(ip, now())) {
      res.status(429).json({ reply: BUSY_REPLY[lang] });
      return;
    }

    const identifier =
      typeof record.business === 'string' ? record.business.trim() : '';
    if (!identifier) {
      res.status(400).json({ error: 'business_required' });
      return;
    }
    if (!IDENTIFIER_PATTERN.test(identifier)) {
      res.status(404).json({ error: 'business_not_found' });
      return;
    }

    const rawMessages = Array.isArray(record.messages) ? record.messages : [];
    const rawUserCount = rawMessages.filter(
      (item) =>
        item &&
        typeof item === 'object' &&
        (item as { role?: unknown }).role === 'user' &&
        typeof (item as { text?: unknown }).text === 'string',
    ).length;
    if (rawUserCount > SESSION_USER_CAP) {
      res.status(429).json({ reply: SESSION_FULL_REPLY[lang] });
      return;
    }

    const messages = sanitizeMessages(record.messages);
    if (messages.length === 0) {
      res.status(400).json({ error: 'no_messages' });
      return;
    }

    const identity = await loadBusinessIdentity(env, fetchFn, identifier);
    if (!identity) {
      res.status(404).json({ error: 'business_not_found' });
      return;
    }

    const result = await generateGroundedReply(messages, lang, {
      env,
      fetchFn,
      now,
      businessId: identity.id,
      businessName: identity.name,
    });
    if (!result.ok) {
      res
        .status(result.error === 'not_configured' ? 503 : 502)
        .json({ error: result.error });
      return;
    }
    res.status(200).json({ reply: result.reply });
  };
}

export default createDeskHandler();

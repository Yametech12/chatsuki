/*
  GT-260: Phase D Messenger bot engine core for Chatsuki.

  This is the server-side engine that will power real Facebook Page
  customer messages. It is built in three layers, all in this file plus
  the webhook handler in api/messenger.ts:

  1. Webhook payload parsing (parseWebhookPayload): Meta webhook JSON
     becomes normalized IncomingPageMessage values. Echoes of the
     Page's own messages, delivery receipts, and read receipts are
     skipped; only real customer text messages enter the pipeline.

  2. The message pipeline (processPageMessage): an incoming message is
     keyed to a business through the connections table (type
     facebook_page, external_id = the Page ID, status connected), then
     answered by generateGroundedReply from api/chat.ts with that
     business's id, so the Messenger desk runs the exact same price and
     grounding rules as the website widget. There is no second copy of
     the price sheet contract or the grounding instruction here, by
     design.

  3. The reply adapter (ReplyAdapter): the pipeline sends through an
     interface. DryRunReplyAdapter records what would be sent and makes
     NO network call; it stays the default. GT-261 adds
     GraphReplyAdapter, the real Meta Graph send, selected only when
     MESSENGER_ENGINE_ENABLED and MESSENGER_LIVE_SEND are both exactly
     "true" (see selectReplyAdapter). The token a real adapter uses is
     behind ConnectionStore.getPageAccessToken, which reads it through
     the service-role-only get_connection_token RPC from
     database/005_token_storage.sql (the token itself lives in Vault).

  GT-261 additions: per-business persona framing runs through the
  shared core in api/chat.ts (the pipeline passes the connection's
  label as the name fallback); a per-PSID conversation history store
  (in-memory for tests, Supabase-backed for production, table from
  database/006_messenger_history.sql); booking draft writes on clear
  booking intent (status draft, never confirmed, no payment logic);
  and a pure hold-expiry function for those drafts. Language: replies
  default to English; per-message language following is Addition 2
  work in the gap plan, not part of this core.

  No em dash characters in this file.
*/

import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  generateGroundedReply,
  sanitizeMessages,
  type ChatMessage,
  type FetchLike,
  type GroundedReplyResult,
  type SheetEnv,
} from './chat.js';

declare const process: { env: Record<string, string | undefined> };

/* ------------------------------------------------------------------ */
/* Normalized incoming message                                         */
/* ------------------------------------------------------------------ */

export interface IncomingPageMessage {
  /* The Facebook Page ID the message was sent to (webhook entry id). */
  pageId: string;
  /* The customer's Page-scoped ID (PSID). */
  senderId: string;
  text: string;
  messageId: string | null;
  timestamp: number | null;
}

interface RawMessagingEvent {
  sender?: { id?: unknown };
  message?: { mid?: unknown; text?: unknown; is_echo?: unknown };
  timestamp?: unknown;
}

interface RawEntry {
  id?: unknown;
  messaging?: unknown;
}

/*
  Normalize a Meta webhook POST body into customer text messages.
  Anything that is not a non-echo text message from a sender is
  skipped: echoes (the Page's own sends, which Meta mirrors back),
  delivery and read receipts, and postbacks (a later step).
*/
export function parseWebhookPayload(body: unknown): IncomingPageMessage[] {
  const out: IncomingPageMessage[] = [];
  if (!body || typeof body !== 'object') return out;
  const entries = (body as { entry?: unknown }).entry;
  if (!Array.isArray(entries)) return out;
  for (const rawEntry of entries as RawEntry[]) {
    if (!rawEntry || typeof rawEntry !== 'object') continue;
    const pageId = typeof rawEntry.id === 'string' ? rawEntry.id : '';
    if (!pageId) continue;
    const messaging = Array.isArray(rawEntry.messaging)
      ? (rawEntry.messaging as RawMessagingEvent[])
      : [];
    for (const event of messaging) {
      if (!event || typeof event !== 'object') continue;
      const message = event.message;
      if (!message || typeof message !== 'object') continue;
      if (message.is_echo === true) continue;
      const senderId =
        event.sender && typeof event.sender.id === 'string' ? event.sender.id : '';
      const text = typeof message.text === 'string' ? message.text : '';
      if (!senderId || !text.trim()) continue;
      out.push({
        pageId,
        senderId,
        text,
        messageId: typeof message.mid === 'string' ? message.mid : null,
        timestamp: typeof event.timestamp === 'number' ? event.timestamp : null,
      });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Connection store: Page ID to business, and the Page token           */
/* ------------------------------------------------------------------ */

export interface PageConnection {
  businessId: string;
  pageId: string;
  status: 'connected' | 'disconnected' | 'error';
  externalLabel: string | null;
}

export interface ConnectionStore {
  findConnectionByPageId(pageId: string): Promise<PageConnection | null>;
  /*
    The Page access token for a business, or null when none is stored.
    Implementations must fetch it server-side only (Vault-backed RPC);
    the token never travels to a browser and is never logged.
  */
  getPageAccessToken(businessId: string): Promise<string | null>;
}

export type StoreFetch = (
  url: string,
  init: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
) => Promise<{ ok: boolean; status?: number; json: () => Promise<unknown> }>;

/*
  The production store: plain fetch against the Supabase REST API with
  the service role key, the same pattern as the price sheet loader in
  api/chat.ts. Returns null (the store is unconfigured) when the
  Supabase URL or service key is missing, so the webhook handler can
  answer 503 instead of guessing.
*/
export class SupabaseConnectionStore implements ConnectionStore {
  private readonly base: string;
  private readonly key: string;
  private readonly fetchFn: StoreFetch;

  constructor(env: SheetEnv, fetchFn: StoreFetch) {
    this.base = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
    this.key = env.SUPABASE_SERVICE_ROLE_KEY || '';
    this.fetchFn = fetchFn;
  }

  static fromEnv(
    env: SheetEnv,
    fetchFn: StoreFetch,
  ): SupabaseConnectionStore | null {
    const base = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
    if (!base || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
    return new SupabaseConnectionStore(env, fetchFn);
  }

  private headers(): Record<string, string> {
    return { apikey: this.key, Authorization: `Bearer ${this.key}` };
  }

  async findConnectionByPageId(pageId: string): Promise<PageConnection | null> {
    try {
      /*
        GT-316: order by created_at ascending so the OLDEST matching
        connection wins deterministically. Before this, the lookup had
        no ordering, so if two rows ever carried the same Page ID the
        winner was whatever Postgres happened to return first. The
        unique index in database/018 makes duplicates impossible once
        the owner applies it; this ordering is the defense in depth
        for the window before that.
      */
      const query =
        'select=business_id,external_id,status,external_label' +
        '&type=eq.facebook_page' +
        `&external_id=eq.${encodeURIComponent(pageId)}` +
        '&order=created_at.asc' +
        '&limit=1';
      const res = await this.fetchFn(`${this.base}/rest/v1/connections?${query}`, {
        headers: this.headers(),
      });
      if (!res.ok) return null;
      const rows = (await res.json()) as
        | Array<{
            business_id?: unknown;
            external_id?: unknown;
            status?: unknown;
            external_label?: unknown;
          }>
        | null;
      const row = Array.isArray(rows) ? rows[0] : undefined;
      if (!row || typeof row.business_id !== 'string') return null;
      const status =
        row.status === 'connected' || row.status === 'error'
          ? row.status
          : 'disconnected';
      return {
        businessId: row.business_id,
        pageId: typeof row.external_id === 'string' ? row.external_id : pageId,
        status,
        externalLabel:
          typeof row.external_label === 'string' ? row.external_label : null,
      };
    } catch {
      return null;
    }
  }

  async getPageAccessToken(businessId: string): Promise<string | null> {
    try {
      const res = await this.fetchFn(`${this.base}/rest/v1/rpc/get_connection_token`, {
        method: 'POST',
        headers: { ...this.headers(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          p_business_id: businessId,
          p_type: 'facebook_page',
        }),
      });
      if (!res.ok) return null;
      const value = (await res.json()) as unknown;
      return typeof value === 'string' && value.length > 0 ? value : null;
    } catch {
      return null;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Reply adapter: interface plus the dry-run implementation            */
/* ------------------------------------------------------------------ */

export interface SendTextInput {
  pageId: string;
  recipientId: string;
  text: string;
  /* Null in dry-run mode and whenever no token is stored yet. */
  accessToken: string | null;
}

export interface SendTextResult {
  ok: boolean;
  messageId: string | null;
  error?: string;
}

export interface ReplyAdapter {
  readonly name: string;
  sendText(input: SendTextInput): Promise<SendTextResult>;
}

export interface RecordedSend extends SendTextInput {
  messageId: string;
}

/*
  The only adapter that exists today. It records every reply the
  pipeline produces and reports success with a synthetic message id.
  It performs NO network call and ignores the access token entirely,
  so running the engine in dry-run can never message a real customer.
*/
export class DryRunReplyAdapter implements ReplyAdapter {
  readonly name = 'dry-run';
  readonly sent: RecordedSend[] = [];
  private counter = 0;

  async sendText(input: SendTextInput): Promise<SendTextResult> {
    this.counter += 1;
    const messageId = `dry-run-${this.counter}`;
    this.sent.push({ ...input, messageId });
    return { ok: true, messageId };
  }
}

export const GRAPH_API_BASE = 'https://graph.facebook.com/v21.0';

/*
  GT-261: the real Meta Graph send adapter, behind the same
  ReplyAdapter interface as the dry-run adapter. It POSTs to the Page
  messages endpoint with the Page access token the pipeline resolved
  from the Vault-backed connection store. It is constructed ONLY by
  selectReplyAdapter under the double flag gate (engine enabled AND
  live send enabled); every other path keeps DryRunReplyAdapter, so
  importing this class can never message a real customer on its own.
  A missing token is a clean failure, never a guess.
*/
export class GraphReplyAdapter implements ReplyAdapter {
  readonly name = 'graph';
  private readonly fetchFn: StoreFetch;
  private readonly apiBase: string;

  constructor(fetchFn: StoreFetch, apiBase: string = GRAPH_API_BASE) {
    this.fetchFn = fetchFn;
    this.apiBase = apiBase.replace(/\/+$/, '');
  }

  async sendText(input: SendTextInput): Promise<SendTextResult> {
    if (!input.accessToken) {
      return { ok: false, messageId: null, error: 'missing_access_token' };
    }
    try {
      const res = await this.fetchFn(
        `${this.apiBase}/${encodeURIComponent(input.pageId)}/messages`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${input.accessToken}`,
          },
          body: JSON.stringify({
            recipient: { id: input.recipientId },
            messaging_type: 'RESPONSE',
            message: { text: input.text },
          }),
        },
      );
      if (!res.ok) {
        return {
          ok: false,
          messageId: null,
          error: `graph_http_${res.status ?? 'unknown'}`,
        };
      }
      const data = (await res.json()) as { message_id?: unknown } | null;
      return {
        ok: true,
        messageId: typeof data?.message_id === 'string' ? data.message_id : null,
      };
    } catch {
      return { ok: false, messageId: null, error: 'graph_fetch_failed' };
    }
  }
}

/* ------------------------------------------------------------------ */
/* Conversation history store (GT-261)                                 */
/* ------------------------------------------------------------------ */

/*
  Per-PSID conversation history, keyed by Page ID + PSID so two Pages
  and two customers never share a thread. The cap matches the website
  widget: the last 12 messages (MAX_HISTORY in api/chat.ts). Stores
  are best-effort by contract: a read failure returns an empty history
  and a write failure returns false, so a history outage degrades the
  desk to single-turn instead of dropping customer messages.
*/
export const HISTORY_LIMIT = 12;

export interface ConversationHistoryStore {
  load(pageId: string, senderId: string): Promise<ChatMessage[]>;
  append(
    pageId: string,
    senderId: string,
    messages: ChatMessage[],
  ): Promise<boolean>;
}

function historyKey(pageId: string, senderId: string): string {
  return `${pageId}::${senderId}`;
}

export class InMemoryHistoryStore implements ConversationHistoryStore {
  private readonly threads = new Map<string, ChatMessage[]>();

  async load(pageId: string, senderId: string): Promise<ChatMessage[]> {
    const thread = this.threads.get(historyKey(pageId, senderId)) ?? [];
    return thread.slice(-HISTORY_LIMIT).map((m) => ({ ...m }));
  }

  async append(
    pageId: string,
    senderId: string,
    messages: ChatMessage[],
  ): Promise<boolean> {
    const key = historyKey(pageId, senderId);
    const thread = [...(this.threads.get(key) ?? []), ...messages];
    this.threads.set(key, thread.slice(-HISTORY_LIMIT));
    return true;
  }
}

/*
  The production history store: plain fetch against the Supabase REST
  API with the service role key, same pattern as the connection store.
  Table: public.messenger_conversation_history, from
  database/006_messenger_history.sql (not yet applied to the live
  database; until it is, reads return empty and writes return false,
  which the pipeline tolerates by design).
*/
export class SupabaseHistoryStore implements ConversationHistoryStore {
  private readonly base: string;
  private readonly key: string;
  private readonly fetchFn: StoreFetch;

  constructor(env: SheetEnv, fetchFn: StoreFetch) {
    this.base = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
    this.key = env.SUPABASE_SERVICE_ROLE_KEY || '';
    this.fetchFn = fetchFn;
  }

  static fromEnv(env: SheetEnv, fetchFn: StoreFetch): SupabaseHistoryStore | null {
    const base = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
    if (!base || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
    return new SupabaseHistoryStore(env, fetchFn);
  }

  private headers(): Record<string, string> {
    return { apikey: this.key, Authorization: `Bearer ${this.key}` };
  }

  async load(pageId: string, senderId: string): Promise<ChatMessage[]> {
    try {
      const query =
        'select=role,text' +
        `&page_id=eq.${encodeURIComponent(pageId)}` +
        `&psid=eq.${encodeURIComponent(senderId)}` +
        '&order=created_at.desc' +
        `&limit=${HISTORY_LIMIT}`;
      const res = await this.fetchFn(
        `${this.base}/rest/v1/messenger_conversation_history?${query}`,
        { headers: this.headers() },
      );
      if (!res.ok) return [];
      const rows = (await res.json()) as
        | Array<{ role?: unknown; text?: unknown }>
        | null;
      if (!Array.isArray(rows)) return [];
      /* Newest first from the query; flip back to conversation order. */
      return rows
        .filter(
          (row) =>
            (row.role === 'user' || row.role === 'model') &&
            typeof row.text === 'string',
        )
        .map((row) => ({
          role: row.role as 'user' | 'model',
          text: row.text as string,
        }))
        .reverse();
    } catch {
      return [];
    }
  }

  async append(
    pageId: string,
    senderId: string,
    messages: ChatMessage[],
  ): Promise<boolean> {
    if (messages.length === 0) return true;
    try {
      const res = await this.fetchFn(
        `${this.base}/rest/v1/messenger_conversation_history`,
        {
          method: 'POST',
          headers: { ...this.headers(), 'Content-Type': 'application/json' },
          body: JSON.stringify(
            messages.map((m) => ({ page_id: pageId, psid: senderId, role: m.role, text: m.text })),
          ),
        },
      );
      return res.ok;
    } catch {
      return false;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Processed-message dedupe (GT-316)                                   */
/* ------------------------------------------------------------------ */

/*
  Meta retries webhook deliveries it does not see acknowledged fast
  enough, and the same inbound message (same mid) can also arrive in
  two separate deliveries. Without dedupe, a retry costs a second
  grounded answer, sends the customer a duplicate reply, and writes a
  second booking draft for one request. This store records the mids
  the pipeline has fully processed, per Page, so a redelivery is
  acknowledged and skipped.

  Contract, deliberately fail-open like the history store: a read
  failure reports "not processed" (the message is handled normally)
  and a write failure is ignored. A dedupe outage can therefore cause
  a duplicate reply, never a dropped customer message.
*/
export interface ProcessedMessageStore {
  hasProcessed(pageId: string, messageId: string): Promise<boolean>;
  markProcessed(pageId: string, messageId: string): Promise<void>;
}

function processedKey(pageId: string, messageId: string): string {
  return `${pageId}::${messageId}`;
}

/*
  Best-effort per-instance store, used when no durable store is
  configured. It survives exactly as long as the function instance,
  which still absorbs the common retry burst (Meta retries cluster in
  the first minutes, usually against the same warm instance). The set
  is capped: once it grows past the cap the oldest entries are
  evicted, so a long-lived instance cannot grow it without bound.
*/
export const IN_MEMORY_DEDUPE_CAP = 1000;

export class InMemoryProcessedMessageStore implements ProcessedMessageStore {
  private readonly seen = new Set<string>();
  private readonly cap: number;

  constructor(cap: number = IN_MEMORY_DEDUPE_CAP) {
    this.cap = cap;
  }

  async hasProcessed(pageId: string, messageId: string): Promise<boolean> {
    return this.seen.has(processedKey(pageId, messageId));
  }

  async markProcessed(pageId: string, messageId: string): Promise<void> {
    const key = processedKey(pageId, messageId);
    if (this.seen.has(key)) return;
    this.seen.add(key);
    while (this.seen.size > this.cap) {
      const oldest = this.seen.values().next().value;
      if (oldest === undefined) break;
      this.seen.delete(oldest);
    }
  }
}

/*
  The durable store: plain fetch against the Supabase REST API with
  the service role key, same pattern as the other stores here. Table:
  public.messenger_processed_messages (its migration is a follow-up
  step; until that table exists, reads fail soft to "not processed"
  and writes fail soft to nothing, exactly the fail-open contract
  above, and the in-memory store remains the working dedupe).
*/
export class SupabaseProcessedMessageStore implements ProcessedMessageStore {
  private readonly base: string;
  private readonly key: string;
  private readonly fetchFn: StoreFetch;

  constructor(env: SheetEnv, fetchFn: StoreFetch) {
    this.base = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
    this.key = env.SUPABASE_SERVICE_ROLE_KEY || '';
    this.fetchFn = fetchFn;
  }

  static fromEnv(
    env: SheetEnv,
    fetchFn: StoreFetch,
  ): SupabaseProcessedMessageStore | null {
    const base = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
    if (!base || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
    return new SupabaseProcessedMessageStore(env, fetchFn);
  }

  private headers(): Record<string, string> {
    return { apikey: this.key, Authorization: `Bearer ${this.key}` };
  }

  async hasProcessed(pageId: string, messageId: string): Promise<boolean> {
    try {
      const query =
        'select=message_id' +
        `&page_id=eq.${encodeURIComponent(pageId)}` +
        `&message_id=eq.${encodeURIComponent(messageId)}` +
        '&limit=1';
      const res = await this.fetchFn(
        `${this.base}/rest/v1/messenger_processed_messages?${query}`,
        { headers: this.headers() },
      );
      if (!res.ok) return false;
      const rows = (await res.json()) as unknown;
      return Array.isArray(rows) && rows.length > 0;
    } catch {
      return false;
    }
  }

  async markProcessed(pageId: string, messageId: string): Promise<void> {
    try {
      await this.fetchFn(`${this.base}/rest/v1/messenger_processed_messages`, {
        method: 'POST',
        headers: {
          ...this.headers(),
          'Content-Type': 'application/json',
          Prefer: 'resolution=ignore-duplicates',
        },
        body: JSON.stringify({ page_id: pageId, message_id: messageId }),
      });
    } catch {
      /* Fail soft by contract: a lost mark only risks a duplicate. */
    }
  }
}

/* ------------------------------------------------------------------ */
/* Booking drafts and hold expiry (GT-261)                             */
/* ------------------------------------------------------------------ */

/*
  A booking draft is the desk's note that a customer clearly asked to
  book at a stated date or time. It is a draft, never a confirmed
  booking: confirmation stays an owner action, and there is no payment
  logic anywhere in this lane. The hold deadline is when the draft
  stops being worth holding the slot for; expireBookingDrafts is the
  pure function that applies it.
*/
export type BookingDraftStatus = 'draft' | 'expired';

export interface BookingDraft {
  id: string;
  businessId: string;
  pageId: string;
  senderId: string;
  serviceName: string | null;
  /* The customer's date and time words, verbatim from the message. */
  requestedForText: string;
  sourceText: string;
  status: BookingDraftStatus;
  createdAt: string;
  holdExpiresAt: string;
}

export interface CreateBookingDraftInput {
  businessId: string;
  pageId: string;
  senderId: string;
  serviceName: string | null;
  requestedForText: string;
  sourceText: string;
  holdExpiresAt: string;
}

export interface BookingDraftStore {
  createDraft(input: CreateBookingDraftInput): Promise<BookingDraft | null>;
}

export class InMemoryBookingDraftStore implements BookingDraftStore {
  readonly drafts: BookingDraft[] = [];
  private counter = 0;
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  async createDraft(input: CreateBookingDraftInput): Promise<BookingDraft> {
    this.counter += 1;
    const draft: BookingDraft = {
      id: `draft-${this.counter}`,
      businessId: input.businessId,
      pageId: input.pageId,
      senderId: input.senderId,
      serviceName: input.serviceName,
      requestedForText: input.requestedForText,
      sourceText: input.sourceText,
      status: 'draft',
      createdAt: new Date(this.now()).toISOString(),
      holdExpiresAt: input.holdExpiresAt,
    };
    this.drafts.push(draft);
    return draft;
  }
}

/*
  The production booking store: inserts a row into public.bookings
  with status 'draft' and source 'messenger'. The live bookings status
  set does not include 'draft' yet (see src/lib/data.ts BookingStatus),
  so this writer waits on a schema step before it can run against the
  live database; until then inserts fail closed (null) and the
  pipeline still answers the customer. No status but draft is ever
  written here.
*/
export class SupabaseBookingDraftStore implements BookingDraftStore {
  private readonly base: string;
  private readonly key: string;
  private readonly fetchFn: StoreFetch;

  constructor(env: SheetEnv, fetchFn: StoreFetch) {
    this.base = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
    this.key = env.SUPABASE_SERVICE_ROLE_KEY || '';
    this.fetchFn = fetchFn;
  }

  static fromEnv(
    env: SheetEnv,
    fetchFn: StoreFetch,
  ): SupabaseBookingDraftStore | null {
    const base = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
    if (!base || !env.SUPABASE_SERVICE_ROLE_KEY) return null;
    return new SupabaseBookingDraftStore(env, fetchFn);
  }

  async createDraft(input: CreateBookingDraftInput): Promise<BookingDraft | null> {
    try {
      const res = await this.fetchFn(`${this.base}/rest/v1/bookings`, {
        method: 'POST',
        headers: {
          apikey: this.key,
          Authorization: `Bearer ${this.key}`,
          'Content-Type': 'application/json',
          Prefer: 'return=representation',
        },
        body: JSON.stringify({
          business_id: input.businessId,
          service_name: input.serviceName ?? input.requestedForText,
          customer_name: null,
          customer_mobile: null,
          scheduled_for: null,
          status: 'draft',
          source: 'messenger',
          messenger_psid: input.senderId,
          notes: `Messenger booking draft. Requested: ${input.requestedForText}. Hold until ${input.holdExpiresAt}. Original message: ${input.sourceText}`,
        }),
      });
      if (!res.ok) return null;
      const rows = (await res.json()) as Array<{ id?: unknown; created_at?: unknown }> | null;
      const row = Array.isArray(rows) ? rows[0] : undefined;
      if (!row || typeof row.id !== 'string') return null;
      return {
        id: row.id,
        businessId: input.businessId,
        pageId: input.pageId,
        senderId: input.senderId,
        serviceName: input.serviceName,
        requestedForText: input.requestedForText,
        sourceText: input.sourceText,
        status: 'draft',
        createdAt:
          typeof row.created_at === 'string'
            ? row.created_at
            : new Date().toISOString(),
        holdExpiresAt: input.holdExpiresAt,
      };
    } catch {
      return null;
    }
  }
}

const BOOKING_INTENT_RE =
  /\b(book|booking|reserve|reservation|appointment|schedule|magpa-?book|pa-?book|mag-?reserve)\b/i;
const DATE_OR_TIME_RE =
  /(\b\d{1,2}:\d{2}\s*(am|pm)?\b|\b\d{1,2}\s*(am|pm)\b|\b(today|tomorrow|tonight|bukas|ngayon)\b|\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday|lunes|martes|miyerkules|huwebes|biyernes|sabado|linggo)\b|\b(january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{1,2}\b|\b\d{1,2}\/\d{1,2}(\/\d{2,4})?\b)/i;
const INFO_QUESTION_RE =
  /\b(what time|when do you|when are you|anong oras|what are your hours|opening hours)\b/i;

export interface BookingIntent {
  serviceName: string | null;
  requestedForText: string;
}

/*
  Clear-intent detection, deliberately conservative: a booking verb
  AND a date or time expression must both be present, and pure
  information questions (opening hours and the like) never count.
  Anything ambiguous returns null and creates no draft.
*/
export function detectBookingIntent(text: string): BookingIntent | null {
  if (!BOOKING_INTENT_RE.test(text)) return null;
  if (INFO_QUESTION_RE.test(text)) return null;
  const when = text.match(DATE_OR_TIME_RE);
  if (!when) return null;
  const service = text.match(
    /\b(?:book|reserve|schedule)\s+(?:an?\s+|the\s+)?([a-z][a-z ]*?)(?=\s+(?:on|at|this|next|tomorrow|today|tonight)\b|\s+\d|\s*$)/i,
  );
  return {
    serviceName: service ? service[1].trim() || null : null,
    requestedForText: when[0],
  };
}

/*
  Pure hold expiry: drafts still in draft status whose hold deadline
  is at or before `now` come back marked expired; everything else
  comes back in `remaining`. Inputs are never mutated, and there is no
  scheduler here: a caller (a later job) decides when to run it.
*/
export function expireBookingDrafts(
  drafts: BookingDraft[],
  now: Date | number,
): { expired: BookingDraft[]; remaining: BookingDraft[] } {
  const at = now instanceof Date ? now.getTime() : now;
  const expired: BookingDraft[] = [];
  const remaining: BookingDraft[] = [];
  for (const draft of drafts) {
    if (draft.status === 'draft' && Date.parse(draft.holdExpiresAt) <= at) {
      expired.push({ ...draft, status: 'expired' });
    } else {
      remaining.push(draft);
    }
  }
  return { expired, remaining };
}

/* How long a booking draft holds its slot before it can expire. */
export const BOOKING_HOLD_MINUTES = 30;

/* ------------------------------------------------------------------ */
/* The message pipeline                                                */
/* ------------------------------------------------------------------ */

export type ProcessOutcome =
  | {
      handled: true;
      businessId: string;
      reply: string;
      messageId: string | null;
      /* GT-261: the booking draft created by this message, if any. */
      bookingDraftId: string | null;
    }
  | {
      handled: false;
      reason:
        | 'unknown_page'
        | 'page_not_connected'
        | 'empty_message'
        | 'duplicate_delivery'
        | 'answer_failed'
        | 'send_failed';
      detail?: string;
    };

export type AnswerFn = (
  messages: ChatMessage[],
  businessId: string,
  businessName?: string,
) => Promise<GroundedReplyResult>;

export interface ProcessDeps {
  store: ConnectionStore;
  adapter: ReplyAdapter;
  /* Defaults to generateGroundedReply keyed by businessId. */
  answer?: AnswerFn;
  env?: Record<string, string | undefined>;
  fetchFn?: FetchLike;
  now?: () => number;
  /* Reply language for the shared engine. Addition 2 extends this. */
  lang?: 'en' | 'tl';
  /*
    GT-261: optional per-PSID history store. When injected, the
    pipeline answers with the thread history and records the exchange;
    when omitted, the pipeline stays stateless, exactly as in GT-260.
  */
  historyStore?: ConversationHistoryStore;
  /*
    GT-261: optional booking draft store. When injected, a message
    with a clear booking intent and a date or time creates one draft.
  */
  bookingStore?: BookingDraftStore;
  /*
    GT-316: optional processed-message dedupe store. When injected, a
    redelivery of an already processed inbound mid is acknowledged
    without answering or drafting again; when omitted, the pipeline
    keeps its pre-GT-316 behavior exactly (the webhook handler wires
    a store in production; see api/messenger.ts).
  */
  dedupeStore?: ProcessedMessageStore;
  /* Hold window for new booking drafts, in minutes. */
  holdMinutes?: number;
}

export async function processPageMessage(
  event: IncomingPageMessage,
  deps: ProcessDeps,
): Promise<ProcessOutcome> {
  const connection = await deps.store.findConnectionByPageId(event.pageId);
  if (!connection) {
    return { handled: false, reason: 'unknown_page' };
  }
  if (connection.status !== 'connected') {
    return { handled: false, reason: 'page_not_connected' };
  }

  const current = sanitizeMessages([{ role: 'user', text: event.text }]);
  if (current.length === 0) {
    return { handled: false, reason: 'empty_message' };
  }

  /*
    GT-316: duplicate delivery check, before any answering work, so a
    Meta retry costs no Gemini call, sends no second reply, and writes
    no second booking draft. Events without a mid cannot be deduped
    and are always processed. The mark is written only after the reply
    send succeeds (below), so a delivery that failed mid-pipeline is
    still processed when Meta retries it.
  */
  if (deps.dedupeStore && event.messageId) {
    const alreadySeen = await deps.dedupeStore.hasProcessed(
      event.pageId,
      event.messageId,
    );
    if (alreadySeen) {
      return { handled: false, reason: 'duplicate_delivery' };
    }
  }

  /*
    GT-261: with a history store, the answer sees the thread (capped at
    the widget's last 12 by the store and by sanitizeMessages); without
    one, the pipeline is the GT-260 single-turn path, unchanged.
  */
  const history = deps.historyStore
    ? await deps.historyStore.load(event.pageId, event.senderId)
    : [];
  const messages = sanitizeMessages([...history, ...current]);

  const answer: AnswerFn =
    deps.answer ??
    ((msgs, businessId, businessName) =>
      generateGroundedReply(msgs, deps.lang ?? 'en', {
        env: deps.env ?? process.env,
        fetchFn: deps.fetchFn,
        now: deps.now,
        businessId,
        businessName,
      }));
  const result = await answer(
    messages,
    connection.businessId,
    connection.externalLabel ?? undefined,
  );
  if (!result.ok) {
    return { handled: false, reason: 'answer_failed', detail: result.error };
  }

  const accessToken = await deps.store.getPageAccessToken(connection.businessId);
  const sent = await deps.adapter.sendText({
    pageId: event.pageId,
    recipientId: event.senderId,
    text: result.reply,
    accessToken,
  });
  if (!sent.ok) {
    return {
      handled: false,
      reason: 'send_failed',
      detail: sent.error ?? 'adapter_error',
    };
  }

  /*
    GT-316: the reply is out, so this delivery counts as processed.
    Marking here (before the best-effort draft write, whose failure
    never un-answers the customer) means a redelivery is skipped even
    if everything after the send failed.
  */
  if (deps.dedupeStore && event.messageId) {
    await deps.dedupeStore.markProcessed(event.pageId, event.messageId);
  }

  if (deps.historyStore) {
    await deps.historyStore.append(event.pageId, event.senderId, [
      ...current,
      { role: 'model', text: result.reply },
    ]);
  }

  /*
    GT-261: a clear booking intent with a date or time writes one
    booking draft. Draft creation is best-effort: a store failure
    never un-answers the customer, it just leaves draft id null.
  */
  let bookingDraftId: string | null = null;
  if (deps.bookingStore) {
    const intent = detectBookingIntent(event.text);
    if (intent) {
      const nowFn = deps.now ?? Date.now;
      const holdMinutes = deps.holdMinutes ?? BOOKING_HOLD_MINUTES;
      try {
        const draft = await deps.bookingStore.createDraft({
          businessId: connection.businessId,
          pageId: event.pageId,
          senderId: event.senderId,
          serviceName: intent.serviceName,
          requestedForText: intent.requestedForText,
          sourceText: event.text,
          holdExpiresAt: new Date(nowFn() + holdMinutes * 60_000).toISOString(),
        });
        bookingDraftId = draft?.id ?? null;
      } catch {
        bookingDraftId = null;
      }
    }
  }

  return {
    handled: true,
    businessId: connection.businessId,
    reply: result.reply,
    messageId: sent.messageId,
    bookingDraftId,
  };
}

/* ------------------------------------------------------------------ */
/* Webhook verification and payload signature                          */
/* ------------------------------------------------------------------ */

/*
  The GET handshake: Meta sends hub.mode, hub.verify_token, and
  hub.challenge. Returns the challenge to echo back when the mode and
  token match the configured verify token, otherwise null.
*/
/*
  GT-316: constant-time string comparison for shared secrets, the
  same pattern verifyPayloadSignature uses for the HMAC. The length
  guard comes first because timingSafeEqual throws on unequal
  lengths; a length mismatch is a mismatch, never an exception.
*/
export function timingSafeStringEqual(given: string, expected: string): boolean {
  const givenBytes = Buffer.from(given, 'utf8');
  const expectedBytes = Buffer.from(expected, 'utf8');
  if (givenBytes.length !== expectedBytes.length) return false;
  return timingSafeEqual(givenBytes, expectedBytes);
}

export function verifyWebhookSubscription(
  query: Record<string, string | string[] | undefined>,
  expectedToken: string | undefined,
): string | null {
  const first = (value: string | string[] | undefined): string =>
    (Array.isArray(value) ? value[0] : value) ?? '';
  if (!expectedToken) return null;
  if (first(query['hub.mode']) !== 'subscribe') return null;
  if (!timingSafeStringEqual(first(query['hub.verify_token']), expectedToken)) {
    return null;
  }
  const challenge = first(query['hub.challenge']);
  return challenge ? challenge : null;
}

export type SignatureCheck = 'verified' | 'invalid' | 'not_configured';

/*
  X-Hub-Signature-256 check, stubbed behind env config: when
  META_APP_SECRET is not set the check reports 'not_configured' and the
  handler decides what that means (today: proceed with a warning,
  because the engine is flag-off by default and runs dry-run only).
  When the secret IS set, the HMAC is computed for real and compared in
  constant time.

  Known stub limit: the handler verifies against the raw body only
  when the platform provides it as a string; with Vercel's default JSON
  body parsing it falls back to a re-serialized body, which is not
  byte-identical to what Meta signed. The production wiring (raw body
  config on the function) lands with the real adapter step and is
  called out in the GT-260 report.
*/
export function verifyPayloadSignature(
  rawBody: string,
  signatureHeader: string | undefined,
  appSecret: string | undefined,
): SignatureCheck {
  if (!appSecret) return 'not_configured';
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) {
    return 'invalid';
  }
  const expected = createHmac('sha256', appSecret).update(rawBody).digest();
  let given: Buffer;
  try {
    given = Buffer.from(signatureHeader.slice('sha256='.length), 'hex');
  } catch {
    return 'invalid';
  }
  if (given.length !== expected.length) return 'invalid';
  return timingSafeEqual(given, expected) ? 'verified' : 'invalid';
}

/* ------------------------------------------------------------------ */
/* Feature flag and env                                                */
/* ------------------------------------------------------------------ */

export interface MessengerEnv {
  MESSENGER_ENGINE_ENABLED?: string | undefined;
  MESSENGER_DRY_RUN?: string | undefined;
  MESSENGER_LIVE_SEND?: string | undefined;
  META_WEBHOOK_VERIFY_TOKEN?: string | undefined;
  META_APP_SECRET?: string | undefined;
}

/* The engine is OFF unless explicitly enabled. Merging this code can
   never change production behavior on its own. */
export function isMessengerEnabled(env: MessengerEnv): boolean {
  return env.MESSENGER_ENGINE_ENABLED === 'true';
}

/* Dry-run is the default and stays on until a real adapter exists. */
export function isDryRun(env: MessengerEnv): boolean {
  return env.MESSENGER_DRY_RUN !== 'false';
}

/*
  GT-261: live sending is a separate, second gate on top of the engine
  flag. Real Graph sends happen only when BOTH MESSENGER_ENGINE_ENABLED
  and MESSENGER_LIVE_SEND are exactly "true"; either flag missing or
  different keeps the dry-run adapter.
*/
export function isLiveSendEnabled(env: MessengerEnv): boolean {
  return isMessengerEnabled(env) && env.MESSENGER_LIVE_SEND === 'true';
}

/*
  GT-261: the one place an adapter is chosen. Injected adapters (tests)
  bypass this; production wiring in api/messenger.ts goes through it
  or through the handler's honest 503 for a non-dry-run request that
  has not enabled live send.
*/
export function selectReplyAdapter(
  env: MessengerEnv,
  fetchFn: StoreFetch,
): ReplyAdapter {
  return isLiveSendEnabled(env)
    ? new GraphReplyAdapter(fetchFn)
    : new DryRunReplyAdapter();
}

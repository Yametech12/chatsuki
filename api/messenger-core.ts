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
     interface. The only implementation that exists today is
     DryRunReplyAdapter, which records what would be sent and makes NO
     network call. No Page access tokens exist yet, so there is
     deliberately no real Graph API sender in this codebase yet; the
     token a real adapter will use is already behind
     ConnectionStore.getPageAccessToken, which reads it through the
     service-role-only get_connection_token RPC from
     database/005_token_storage.sql (the token itself lives in Vault).

  Conversation state: the pipeline is single-turn today. Each customer
  message is answered on its own; a per-PSID history store is a later
  step and is called out in the GT-260 report. Language: replies default
  to English; per-message language following is Addition 2 work in the
  gap plan, not part of this core.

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
} from './chat';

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
      const query =
        'select=business_id,external_id,status,external_label' +
        '&type=eq.facebook_page' +
        `&external_id=eq.${encodeURIComponent(pageId)}` +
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

/* ------------------------------------------------------------------ */
/* The message pipeline                                                */
/* ------------------------------------------------------------------ */

export type ProcessOutcome =
  | {
      handled: true;
      businessId: string;
      reply: string;
      messageId: string | null;
    }
  | {
      handled: false;
      reason:
        | 'unknown_page'
        | 'page_not_connected'
        | 'empty_message'
        | 'answer_failed'
        | 'send_failed';
      detail?: string;
    };

export type AnswerFn = (
  messages: ChatMessage[],
  businessId: string,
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

  const messages = sanitizeMessages([{ role: 'user', text: event.text }]);
  if (messages.length === 0) {
    return { handled: false, reason: 'empty_message' };
  }

  const answer: AnswerFn =
    deps.answer ??
    ((msgs, businessId) =>
      generateGroundedReply(msgs, deps.lang ?? 'en', {
        env: deps.env ?? process.env,
        fetchFn: deps.fetchFn,
        now: deps.now,
        businessId,
      }));
  const result = await answer(messages, connection.businessId);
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
  return {
    handled: true,
    businessId: connection.businessId,
    reply: result.reply,
    messageId: sent.messageId,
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
export function verifyWebhookSubscription(
  query: Record<string, string | string[] | undefined>,
  expectedToken: string | undefined,
): string | null {
  const first = (value: string | string[] | undefined): string =>
    (Array.isArray(value) ? value[0] : value) ?? '';
  if (!expectedToken) return null;
  if (first(query['hub.mode']) !== 'subscribe') return null;
  if (first(query['hub.verify_token']) !== expectedToken) return null;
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

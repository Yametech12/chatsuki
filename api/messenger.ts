/*
  GT-260: Phase D Messenger webhook endpoint for Chatsuki.
  POST /api/messenger receives Meta webhook events for connected
  Facebook Pages; GET /api/messenger answers the webhook subscription
  handshake.

  The engine is feature-flagged OFF by default: unless
  MESSENGER_ENGINE_ENABLED is exactly "true", every request answers
  404 and production behavior is unchanged. Sends go through the
  dry-run adapter unless BOTH the engine flag and MESSENGER_LIVE_SEND
  are exactly "true" (GT-261), in which case the real Graph adapter
  sends with the Page token from the Vault-backed connection store.
  Asking for non-dry-run without enabling live send still answers 503
  rather than silently dropping customer messages.

  Configuration (Vercel project env, never committed):
    MESSENGER_ENGINE_ENABLED   "true" to enable, anything else is off
    META_WEBHOOK_VERIFY_TOKEN  token echoed in the GET handshake
    META_APP_SECRET            enables X-Hub-Signature-256 checking
    MESSENGER_DRY_RUN          "false" asks for the real adapter
    MESSENGER_LIVE_SEND        "true" (with the engine flag) selects
                               the real Graph adapter; anything else
                               keeps dry-run sends
    SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
                               the connections store (005 token storage),
                               the history store (006), booking drafts

  The engine core (payload parsing, the per-business pipeline, the
  adapter interface) lives in api/_messengerCore.ts; the grounded
  answering rules live in api/chat.ts and are shared, not copied.

  GT-316: two hardening changes land here.
  - Duplicate deliveries: the handler wires a processed-message
    dedupe store into the pipeline (durable when a history store is
    configured, in-memory per instance otherwise), so a Meta retry
    of an already answered message is acknowledged, not answered
    twice.
  - Per-sender throttle: each event also passes the durable 011
    rate limit (bucket "messenger", key Page ID + PSID) through the
    shared checkDurableThrottle helper from api/chat.ts, failing
    open exactly like /api/chat and /api/pilot do.

  No em dash characters in this file.
*/

import {
  InMemoryProcessedMessageStore,
  SupabaseBookingDraftStore,
  SupabaseConnectionStore,
  SupabaseHistoryStore,
  SupabaseProcessedMessageStore,
  isDryRun,
  isLiveSendEnabled,
  isMessengerEnabled,
  parseWebhookPayload,
  processPageMessage,
  selectReplyAdapter,
  verifyPayloadSignature,
  verifyWebhookSubscription,
  type BookingDraftStore,
  type ConnectionStore,
  type ConversationHistoryStore,
  type MessengerEnv,
  type ProcessedMessageStore,
  type ReplyAdapter,
} from './_messengerCore.js';
import { checkDurableThrottle, type FetchLike } from './chat.js';
import { readRawBody } from './_rawBody.js';

declare const process: { env: Record<string, string | undefined> };

export const maxDuration = 30;

interface WebhookRequest {
  method?: string;
  headers: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
  rawBody?: string;
}

interface WebhookResponse {
  status: (code: number) => WebhookResponse;
  json: (body: unknown) => void;
  send: (body: string) => void;
}

export interface MessengerHandlerDeps {
  env?: Record<string, string | undefined>;
  fetchFn?: FetchLike;
  now?: () => number;
  /* Test seams: inject a store and adapter instead of building them. */
  store?: ConnectionStore | null;
  adapter?: ReplyAdapter;
  /* GT-261 test seams: inject history and booking draft stores. */
  historyStore?: ConversationHistoryStore;
  bookingStore?: BookingDraftStore;
  /* GT-316 test seam: inject the dedupe store instead of wiring one. */
  dedupeStore?: ProcessedMessageStore;
}

function headerValue(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const value = headers[name];
  return Array.isArray(value) ? value[0] : value;
}

export function createMessengerHandler(deps: MessengerHandlerDeps = {}) {
  const env = deps.env ?? process.env;
  const fetchFn: FetchLike = deps.fetchFn ?? (fetch as unknown as FetchLike);
  /*
    GT-316: the per-instance dedupe fallback lives for exactly the
    life of this handler (in production, one handler per function
    instance), matching the best-effort contract in _messengerCore.
  */
  const inMemoryDedupeStore = new InMemoryProcessedMessageStore();

  return async function handler(req: WebhookRequest, res: WebhookResponse) {
    const mEnv: MessengerEnv = env;
    if (!isMessengerEnabled(mEnv)) {
      res.status(404).json({ error: 'not_found' });
      return;
    }

    if (req.method === 'GET') {
      const challenge = verifyWebhookSubscription(
        req.query ?? {},
        env.META_WEBHOOK_VERIFY_TOKEN,
      );
      if (challenge === null) {
        res.status(403).json({ error: 'verification_failed' });
        return;
      }
      res.status(200).send(challenge);
      return;
    }

    if (req.method !== 'POST') {
      res.status(405).json({ error: 'method_not_allowed' });
      return;
    }

    /*
      Audit fix: verify the signature over the exact bytes Meta signed.
      Order of preference: a rawBody the host already provides (tests,
      other hosts), then the raw bytes replayed by the Vercel Node
      runtime (api/_rawBody.ts), then, as a last resort only, a
      re-serialized body (can reject genuine non-ASCII payloads, see
      the note on verifyPayloadSignature). This read must happen once,
      before anything else touches the request stream.
    */
    const rawBytes: Buffer | string | null =
      typeof req.rawBody === 'string'
        ? req.rawBody
        : await readRawBody(req as Parameters<typeof readRawBody>[0]);

    /*
      Parse the same bytes that were verified, not the runtime copy.
      req.body is only touched when no raw bytes exist: on Vercel it
      is a lazy getter that throws on malformed JSON.
    */
    let body: unknown = null;
    if (rawBytes !== null) {
      try {
        body = JSON.parse(
          typeof rawBytes === 'string' ? rawBytes : rawBytes.toString('utf8'),
        );
      } catch {
        body = null;
      }
    } else {
      body = req.body;
      if (typeof body === 'string') {
        try {
          body = JSON.parse(body);
        } catch {
          body = null;
        }
      }
    }

    const signature = verifyPayloadSignature(
      rawBytes !== null
        ? rawBytes
        : typeof req.body === 'string'
          ? req.body
          : JSON.stringify(req.body ?? ''),
      headerValue(req.headers, 'x-hub-signature-256'),
      env.META_APP_SECRET,
    );
    if (signature === 'invalid') {
      res.status(401).json({ error: 'invalid_signature' });
      return;
    }
    if (signature === 'not_configured') {
      /*
        GT-303: fail closed. Reaching this point means the engine is
        enabled (the flag check at the top already returned 404 when
        it is not), so an enabled engine without META_APP_SECRET must
        not process unverified payloads. Answer 503 and stop here
        instead of warning and continuing as before.
      */
      res.status(503).json({ error: 'app_secret_not_configured' });
      return;
    }

    const events = parseWebhookPayload(body);
    if (events.length === 0) {
      res.status(200).json({ received: true, processed: 0, outcomes: [] });
      return;
    }

    if (!isDryRun(mEnv) && !deps.adapter && !isLiveSendEnabled(mEnv)) {
      /* Non-dry-run was requested but live send is not enabled:
         refuse honestly instead of silently dropping messages. */
      res.status(503).json({ error: 'real_adapter_not_implemented' });
      return;
    }

    const store =
      deps.store !== undefined
        ? deps.store
        : SupabaseConnectionStore.fromEnv(env, fetchFn);
    if (!store) {
      res.status(503).json({ error: 'store_not_configured' });
      return;
    }
    /*
      GT-261: the adapter comes from the one selection point. An
      injected adapter wins; otherwise live send (both flags exactly
      "true") selects the Graph adapter and everything else dry-run.
    */
    const adapter: ReplyAdapter =
      deps.adapter ?? selectReplyAdapter(mEnv, fetchFn);
    /*
      GT-261: history and booking stores default to the Supabase
      implementations when the service env is configured, and stay
      off (stateless pipeline, no drafts) when it is not.
    */
    const historyStore =
      deps.historyStore ?? SupabaseHistoryStore.fromEnv(env, fetchFn) ?? undefined;
    const bookingStore =
      deps.bookingStore ?? SupabaseBookingDraftStore.fromEnv(env, fetchFn) ?? undefined;
    /*
      GT-316: dedupe store selection. An injected store wins. When a
      history store is configured (injected, or the Supabase store
      builds from env), the durable processed-message store is used
      so dedupe survives across function instances; when the durable
      store cannot build either, and whenever no history store is
      configured at all, the per-instance in-memory store is the
      best-effort fallback.
    */
    const dedupeStore: ProcessedMessageStore =
      deps.dedupeStore ??
      (historyStore
        ? (SupabaseProcessedMessageStore.fromEnv(env, fetchFn) ??
          inMemoryDedupeStore)
        : inMemoryDedupeStore);

    const outcomes: Array<{
      handled: boolean;
      reason?: string;
      businessId?: string;
    }> = [];
    for (const event of events) {
      /*
        GT-316: per-sender durable throttle (011), reusing the
        /api/chat helper. Bucket "messenger", key Page ID + PSID, so
        one abusive sender cannot make every inbound message cost a
        Gemini call. The helper fails open (null) whenever the
        durable layer is unconfigured or down, leaving behavior
        exactly as before in that case.
      */
      const throttled =
        (await checkDurableThrottle(
          env,
          fetchFn,
          'messenger',
          `${event.pageId}:${event.senderId}`,
        )) === true;
      if (throttled) {
        outcomes.push({ handled: false, reason: 'rate_limited' });
        continue;
      }
      const outcome = await processPageMessage(event, {
        store,
        adapter,
        env,
        fetchFn,
        now: deps.now,
        historyStore,
        bookingStore,
        dedupeStore,
      });
      outcomes.push(
        outcome.handled
          ? { handled: true, businessId: outcome.businessId }
          : { handled: false, reason: outcome.reason },
      );
    }
    res.status(200).json({ received: true, processed: events.length, outcomes });
  };
}

export default createMessengerHandler();

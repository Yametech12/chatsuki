import type { SiteLanguage } from '../i18n/copy';
import { answerQuestion } from './siteBot';

/*
  GT-233: client side of the in-site front desk. The widget talks to the
  Gemini-backed /api/chat function first; any failure (network, timeout,
  non-200, missing key on the server) silently falls back to the rule-based
  siteBot answers, so the bot is never visibly dead. The shaping rules here
  mirror the server guards: 500 characters per message, last 12 messages of
  history, about 30 user messages per session.

  GT-302: the fallback takes no price sheet, by design. This widget is the
  public marketing site's front desk, including for a signed-in owner, so
  its rule-based answers are always the published Chatsuki answers and can
  never quote a business's own price sheet items as Chatsuki prices.
*/

export interface ChatTurn {
  role: 'user' | 'bot';
  text: string;
}

export interface ChatRequestMessage {
  role: 'user' | 'model';
  text: string;
}

export interface ChatRequestBody {
  messages: ChatRequestMessage[];
  lang: SiteLanguage;
}

export const CHAT_MESSAGE_LIMIT = 500;
export const CHAT_HISTORY_LIMIT = 12;
export const CHAT_SESSION_CAP = 30;
/*
  GT-257 Phase 1: this 12s client budget now sits just above the server
  deadlines in api/chat.ts (3s sheet fetch + 8s Gemini call, worst case
  about 11s), so the server answers or fails inside the budget and this
  abort remains only a last-resort guard, not the normal timeout path.
*/
export const CHAT_TIMEOUT_MS = 12000;

export function buildChatRequest(history: ChatTurn[], lang: SiteLanguage): ChatRequestBody {
  const mapped = history
    .filter((turn) => turn.text.trim().length > 0)
    .slice(-CHAT_HISTORY_LIMIT)
    .map<ChatRequestMessage>((turn) => ({
      role: turn.role === 'bot' ? 'model' : 'user',
      text: turn.text.slice(0, CHAT_MESSAGE_LIMIT),
    }));
  // The widget thread opens with the bot greeting; the Gemini conversation
  // must start with a user turn, so a leading model message is dropped.
  const messages = mapped[0]?.role === 'model' ? mapped.slice(1) : mapped;
  return { messages, lang };
}

export function parseChatResponse(data: unknown): string | null {
  if (data && typeof data === 'object' && 'reply' in data) {
    const reply = (data as { reply: unknown }).reply;
    if (typeof reply === 'string' && reply.trim().length > 0) {
      return reply;
    }
  }
  return null;
}

export type ChatFetcher = (
  input: string,
  init: {
    method: string;
    headers: Record<string, string>;
    body: string;
    signal: AbortSignal;
  },
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

export async function fetchGeminiReply(
  history: ChatTurn[],
  lang: SiteLanguage,
  fetcher: ChatFetcher = fetch as unknown as ChatFetcher,
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CHAT_TIMEOUT_MS);
  try {
    const res = await fetcher('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(buildChatRequest(history, lang)),
      signal: controller.signal,
    });
    // A throttled response still carries a polite reply; surface it instead
    // of treating the turn as a failure.
    const reply = parseChatResponse(await res.json().catch(() => null));
    if (reply) return reply;
    if (!res.ok) throw new Error(`chat api status ${res.status}`);
    throw new Error('chat api empty reply');
  } finally {
    clearTimeout(timer);
  }
}

export function fallbackReply(history: ChatTurn[], lang: SiteLanguage): string {
  const lastUser = [...history].reverse().find((turn) => turn.role === 'user');
  return answerQuestion(lastUser?.text ?? '', lang).text;
}

export async function getBotReply(
  history: ChatTurn[],
  lang: SiteLanguage,
  fetcher?: ChatFetcher,
): Promise<{ text: string; source: 'gemini' | 'fallback' }> {
  try {
    const text = await fetchGeminiReply(history, lang, fetcher);
    return { text, source: 'gemini' };
  } catch {
    return { text: fallbackReply(history, lang), source: 'fallback' };
  }
}

/*
  Improvement 17 (Mission 13, widget half): reply-timing harness.
  Capture only. The store half is pikas follow-up. No frontend
  store-write path exists for timing samples: recordUsage lives
  server-side in api/_agentCore.ts and writes agent_api_audit with
  the service key, and no browser-callable endpoint accepts a timing
  sample, so this module must not invent a table or an endpoint.
  The widget records one sample per completed live reply and hands
  it to sendReplyTimingSample, the hook point pikas wires to the
  durable store under the same best-effort contract as recordUsage:
  a failed write never blocks the reply. Until it is wired, the
  function is a no-op and samples stay in memory only. No number is
  published from these samples; the 100-sample measurement and the
  gloss decision come after merge+deploy, not in this mission.
*/

export type ReplyTimingChannel = 'widget' | 'desk' | 'messenger';

export interface ReplyTimingSample {
  t0: number;
  t1: number;
  ms: number;
  channel: ReplyTimingChannel;
  at: string;
}

export function buildReplyTimingSample(
  t0: number,
  t1: number,
  channel: ReplyTimingChannel,
): ReplyTimingSample {
  return { t0, t1, ms: t1 - t0, channel, at: new Date().toISOString() };
}

/*
  Hook point for pikas: POST the sample to the durable store here.
  Callers fire and forget; never await this in the reply path.
*/
export async function sendReplyTimingSample(
  sample: ReplyTimingSample,
): Promise<void> {
  void sample;
}

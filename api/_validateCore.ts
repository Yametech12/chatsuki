/*
  GT-292 Phase A: shared strict payload validation for the chat and
  desk handlers. Hand-rolled, no dependencies, following the pattern
  already used in api/chat.ts and api/desk.ts.

  What this module does NOT do: it does not sanitize. sanitizeMessages
  in api/chat.ts keeps its existing contract (truncate each message
  to 500 characters, keep the last 12, merge same-role turns) because
  the Messenger core depends on that forgiving behavior. This module
  runs at the HTTP boundary BEFORE sanitizeMessages and rejects the
  payloads sanitization used to silently swallow: wrong types,
  unknown or malformed roles, invalid lang values, and payloads that
  are oversized as a whole or in a single field.

  Error contract, shared by both handlers:
  - Missing or empty message list: { error: "no_messages" }, 400,
    the pre-existing shape.
  - Any other validation failure: { error: "invalid_request",
    field }, 400, where field names the failing part ("lang",
    "messages", "role", "text", "body", "action").
  - Whole-body oversize: { error: "payload_too_large" }, 400.
*/

/*
  Whole-body cap, in serialized characters. A legitimate chat payload
  is at most 100 messages, and the desk session cap stops a session
  at 30 user turns; the real widgets send the last 12 messages of at
  most 500 characters each, about 6,500 characters with JSON overhead.
  20,000 leaves generous headroom for the desk history and for a
  booking body (field caps sum to about 1,100 characters) while still
  cutting abuse payloads before any upstream call.
*/
export const MAX_BODY_CHARS = 20_000;

/* Raw message count cap, before the last-12 history slice. */
export const MAX_MESSAGES = 100;

/*
  Per-message raw cap, in characters. Messages up to this size keep
  the existing behavior (sanitizeMessages truncates to 500); a single
  message beyond it is rejected instead of silently truncated, so a
  multi-kilobyte blob cannot ride in as one "message".
*/
export const MAX_RAW_MESSAGE_CHARS = 5_000;

export function serializedBodyLength(body: unknown): number | null {
  if (typeof body === 'string') return body.length;
  try {
    const text = JSON.stringify(body);
    return typeof text === 'string' ? text.length : null;
  } catch {
    return null;
  }
}

/*
  True when the body is oversized, or when it cannot be serialized at
  all (a circular or otherwise unserializable body is not a payload
  either handler can trust, so it counts as too large here and the
  caller answers the same 400).
*/
export function isBodyTooLarge(body: unknown): boolean {
  const length = serializedBodyLength(body);
  return length === null || length > MAX_BODY_CHARS;
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/*
  Strict lang: "en" and "tl" are the only values the real payloads
  carry. A missing lang (undefined or null) still defaults to "en",
  exactly as before, because deployed clients and existing callers
  omit it. Any other present value (another string, a number, an
  object) is invalid and the caller answers 400.
*/
export function parseLangStrict(raw: unknown): 'en' | 'tl' | null {
  if (raw === undefined || raw === null || raw === 'en') return 'en';
  if (raw === 'tl') return 'tl';
  return null;
}

/* Lenient lang for pre-validation replies (the throttle busy line). */
export function langForReply(raw: unknown): 'en' | 'tl' {
  return raw === 'tl' ? 'tl' : 'en';
}

export type MessagesValidation =
  | { ok: true }
  | { ok: false; error: 'no_messages' | 'invalid_request'; field?: string };

/*
  Strict structural check of a chat messages payload, fitted to the
  real shape: an array of { role: "user" | "model", text: string }.
  Empty or missing lists report "no_messages" so the handlers keep
  their existing shape for the common empty case. Extra keys on a
  message object are ignored, as before. Empty-string texts pass
  here; sanitizeMessages drops them and the handlers then answer
  "no_messages" if nothing remains, as before.
*/
export function validateMessagesPayload(raw: unknown): MessagesValidation {
  if (raw === undefined || raw === null) return { ok: false, error: 'no_messages' };
  if (!Array.isArray(raw)) return { ok: false, error: 'invalid_request', field: 'messages' };
  if (raw.length === 0) return { ok: false, error: 'no_messages' };
  if (raw.length > MAX_MESSAGES) {
    return { ok: false, error: 'invalid_request', field: 'messages' };
  }
  for (const item of raw) {
    if (!isPlainRecord(item)) {
      return { ok: false, error: 'invalid_request', field: 'messages' };
    }
    if (item.role !== 'user' && item.role !== 'model') {
      return { ok: false, error: 'invalid_request', field: 'role' };
    }
    if (typeof item.text !== 'string') {
      return { ok: false, error: 'invalid_request', field: 'text' };
    }
    if (item.text.length > MAX_RAW_MESSAGE_CHARS) {
      return { ok: false, error: 'invalid_request', field: 'text' };
    }
  }
  return { ok: true };
}

/*
  GT-292: the optional booking partySize. Absent (undefined or null)
  is fine and yields no value. When present it must be a JSON number
  that is an integer from 1 to 200: strings (even numeric ones),
  floats, booleans, zero, negatives, and values above 200 all fail,
  and the desk handler answers 400 invalid_booking, field partySize.
*/
export function validatePartySize(
  raw: unknown,
): { ok: true; value?: number } | { ok: false } {
  if (raw === undefined || raw === null) return { ok: true };
  if (typeof raw !== 'number' || !Number.isInteger(raw)) return { ok: false };
  if (raw < 1 || raw > 200) return { ok: false };
  return { ok: true, value: raw };
}

/*
  Audit fix (webhook signature): read the exact bytes Meta signed.

  Why this exists: Meta computes X-Hub-Signature-256 over the raw
  request body. Vercel's Node runtime parses JSON bodies for the
  handler, and Meta escapes non-ASCII characters as \uXXXX sequences
  that JSON.stringify never reproduces, so an HMAC over a
  re-serialized req.body rejects genuine webhooks as soon as a
  customer sends an emoji or an accented name.

  How the runtime behaves (read from @vercel/node's request helpers):
  it buffers the whole body first, then replays that buffer to
  req.on('data') and req.on('end') listeners, while req.body is a lazy
  getter parsed from the same buffer. So the raw bytes are available
  through those two events, once. The Next.js style
  config.api.bodyParser = false is NOT honored by this runtime, so it
  is not used here.

  Rules for callers:
  - Call this once per request. The replayed stream cannot be read a
    second time, so a second call would wait for its timeout.
  - Do not subscribe to the 'readable' or 'close' events or use
    for await on the request: only 'data' and 'end' are replayed.
  - Pass the bytes (Buffer) to the HMAC, never a decoded string, so
    invalid UTF-8 cannot change what is hashed.

  Resolves null (never rejects, never hangs) when the request has no
  readable stream (unit tests that pass a plain object), the stream
  errors, the body exceeds maxBytes, or timeoutMs passes.
*/

export interface RawBodySource {
  on?: (event: string, listener: (...args: unknown[]) => void) => unknown;
}

export interface ReadRawBodyOptions {
  /* Meta webhook batches are small; 1 MiB is a generous ceiling. */
  maxBytes?: number;
  timeoutMs?: number;
}

export const RAW_BODY_MAX_BYTES = 1024 * 1024;
export const RAW_BODY_TIMEOUT_MS = 5_000;

export function readRawBody(
  req: RawBodySource,
  options: ReadRawBodyOptions = {},
): Promise<Buffer | null> {
  const maxBytes = options.maxBytes ?? RAW_BODY_MAX_BYTES;
  const timeoutMs = options.timeoutMs ?? RAW_BODY_TIMEOUT_MS;
  if (typeof req.on !== 'function') return Promise.resolve(null);
  const subscribe = req.on.bind(req);

  return new Promise<Buffer | null>((resolve) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = (value: Buffer | null): void => {
      if (settled) return;
      settled = true;
      if (timer !== undefined) clearTimeout(timer);
      resolve(value);
    };

    timer = setTimeout(() => finish(null), timeoutMs);

    subscribe('data', (chunk: unknown) => {
      if (settled) return;
      const buf = Buffer.isBuffer(chunk)
        ? chunk
        : typeof chunk === 'string'
          ? Buffer.from(chunk, 'utf8')
          : null;
      if (!buf) {
        finish(null);
        return;
      }
      size += buf.length;
      if (size > maxBytes) {
        finish(null);
        return;
      }
      chunks.push(buf);
    });
    subscribe('end', () => finish(Buffer.concat(chunks)));
    subscribe('error', () => finish(null));
  });
}

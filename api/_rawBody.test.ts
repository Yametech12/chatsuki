import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { PassThrough } from 'node:stream';
import { describe, it } from 'node:test';
import { readRawBody } from './_rawBody';
import { verifyPayloadSignature, DryRunReplyAdapter } from './_messengerCore';
import { createMessengerHandler } from './messenger';

/*
  Audit fix: the Messenger webhook must verify the exact bytes Meta
  signed. These tests model the @vercel/node request helpers: the body
  is buffered, replayed through req.on('data'|'end'), and req.body is a
  lazy getter parsed from the same buffer. No network, no real secrets.
*/

const SECRET = 'app-secret';

/* Meta escapes non-ASCII as \uXXXX (lowercase hex); JSON.stringify does not. */
const RAW_NON_ASCII =
  '{"object":"page","entry":[{"id":"page-1","messaging":[{"sender":{"id":"psid-1"},' +
  '"timestamp":111,"message":{"mid":"m1","text":"Magkano po, Mar\\u00eda? \\ud83d\\ude00"}}]}]}';

function sign(raw: string | Buffer): string {
  return 'sha256=' + createHmac('sha256', SECRET).update(raw).digest('hex');
}

/* A request that behaves like the Vercel Node helpers. */
function vercelLikeReq(raw: string, headers: Record<string, string>) {
  const originalStream = new PassThrough();
  originalStream.end(); // the runtime already drained the original stream
  const replay = new PassThrough();
  const replayOn = replay.on.bind(replay);
  const originalOn = originalStream.on.bind(originalStream);
  replay.write(Buffer.from(raw, 'utf8'));
  replay.end();

  let bodyReads = 0;
  const req = {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    on: (name: string, cb: (...args: unknown[]) => void) =>
      name === 'data' || name === 'end' ? replayOn(name, cb) : originalOn(name, cb),
  } as Record<string, unknown>;
  Object.defineProperty(req, 'body', {
    configurable: true,
    enumerable: true,
    get: () => {
      bodyReads += 1;
      return JSON.parse(raw);
    },
  });
  return { req, bodyReads: () => bodyReads };
}

function mockRes() {
  const res = {
    statusCode: 0,
    payload: undefined as unknown,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(body: unknown) {
      res.payload = body;
    },
    send(body: string) {
      res.payload = body;
    },
  };
  return res;
}

describe('readRawBody', () => {
  it('returns the exact bytes the runtime replays', async () => {
    const { req } = vercelLikeReq(RAW_NON_ASCII, {});
    const bytes = await readRawBody(req as never);
    assert.ok(bytes);
    assert.equal(bytes.toString('utf8'), RAW_NON_ASCII);
  });

  it('resolves null for a request with no readable stream', async () => {
    assert.equal(await readRawBody({}), null);
  });

  it('resolves null instead of hanging when the stream never ends', async () => {
    const never = new PassThrough();
    const started = Date.now();
    const bytes = await readRawBody(never as never, { timeoutMs: 40 });
    assert.equal(bytes, null);
    assert.ok(Date.now() - started < 1000);
  });

  it('resolves null when the body exceeds maxBytes', async () => {
    const big = new PassThrough();
    big.end(Buffer.alloc(64, 'a'));
    assert.equal(await readRawBody(big as never, { maxBytes: 16 }), null);
  });
});

describe('signature over raw bytes versus a re-serialized body', () => {
  it('shows the old approach rejects a genuine non-ASCII payload', () => {
    const reserialized = JSON.stringify(JSON.parse(RAW_NON_ASCII));
    assert.notEqual(reserialized, RAW_NON_ASCII);
    assert.equal(
      verifyPayloadSignature(reserialized, sign(RAW_NON_ASCII), SECRET),
      'invalid',
    );
  });

  it('verifies the exact raw bytes, as string or Buffer', () => {
    assert.equal(
      verifyPayloadSignature(RAW_NON_ASCII, sign(RAW_NON_ASCII), SECRET),
      'verified',
    );
    assert.equal(
      verifyPayloadSignature(Buffer.from(RAW_NON_ASCII), sign(RAW_NON_ASCII), SECRET),
      'verified',
    );
  });
});

describe('createMessengerHandler with a Vercel-like request', () => {
  const env = {
    MESSENGER_ENGINE_ENABLED: 'true',
    META_APP_SECRET: SECRET,
    GEMINI_API_KEY: 'test-key',
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'test-service-key',
  };
  const store = {
    findConnectionByPageId: async () => ({
      businessId: 'biz-1',
      pageId: 'page-1',
      status: 'connected' as const,
      externalLabel: null,
    }),
    getPageAccessToken: async () => null,
  };
  const fetchFn = async (url: string) => {
    if (url.includes('generativelanguage.googleapis.com')) {
      return {
        ok: true,
        json: async () => ({ candidates: [{ content: { parts: [{ text: 'Hi po' }] } }] }),
      };
    }
    return { ok: false, json: async () => null };
  };

  it('accepts a genuine signed payload with non-ASCII text', async () => {
    const adapter = new DryRunReplyAdapter();
    const handler = createMessengerHandler({ env, store, adapter, fetchFn: fetchFn as never });
    const { req } = vercelLikeReq(RAW_NON_ASCII, {
      'x-hub-signature-256': sign(RAW_NON_ASCII),
    });
    const res = mockRes();
    await handler(req as never, res as never);
    assert.equal(res.statusCode, 200);
    assert.equal((res.payload as { processed: number }).processed, 1);
    assert.equal(adapter.sent.length, 1);
  });

  it('still rejects a forged signature', async () => {
    const adapter = new DryRunReplyAdapter();
    const handler = createMessengerHandler({ env, store, adapter, fetchFn: fetchFn as never });
    const { req } = vercelLikeReq(RAW_NON_ASCII, {
      'x-hub-signature-256': 'sha256=' + '0'.repeat(64),
    });
    const res = mockRes();
    await handler(req as never, res as never);
    assert.equal(res.statusCode, 401);
    assert.equal(adapter.sent.length, 0);
  });

  it('rejects a body tampered after signing', async () => {
    const adapter = new DryRunReplyAdapter();
    const handler = createMessengerHandler({ env, store, adapter, fetchFn: fetchFn as never });
    const tampered = RAW_NON_ASCII.replace('Magkano', 'Libre');
    const { req } = vercelLikeReq(tampered, {
      'x-hub-signature-256': sign(RAW_NON_ASCII),
    });
    const res = mockRes();
    await handler(req as never, res as never);
    assert.equal(res.statusCode, 401);
  });

  it('never touches the lazy req.body getter when raw bytes exist', async () => {
    const handler = createMessengerHandler({
      env,
      store,
      adapter: new DryRunReplyAdapter(),
      fetchFn: fetchFn as never,
    });
    const { req, bodyReads } = vercelLikeReq(RAW_NON_ASCII, {
      'x-hub-signature-256': sign(RAW_NON_ASCII),
    });
    await handler(req as never, mockRes() as never);
    assert.equal(bodyReads(), 0);
  });
});

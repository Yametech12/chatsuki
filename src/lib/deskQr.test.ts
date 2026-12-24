import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { deskQrFor, deskQrSvgPath } from './deskQr';
import { deskUrlFor } from './deskSlug';

/*
  Cycle 2 Phase B: the counter QR encodes the desk URL exactly,
  keeps its quiet zone, and never carries a payment payload. The
  card component prints the slug and the typed URL under the code
  so a customer can still reach the desk without scanning.
*/

const BUSINESS = { id: 'aaaaaaaa-1111-4000-8000-000000000001', slug: 'kape-kalma' };

describe('Cycle 2 Phase B: desk QR standee', () => {
  it('encodes exactly the deskUrlFor output', () => {
    const url = deskUrlFor(BUSINESS);
    const qr = deskQrFor(url);
    assert.equal(qr.payload, 'https://chatsuki.vercel.app/desk/kape-kalma');
    assert.equal(qr.payload, url);
  });

  it('falls back to the UUID desk URL when no slug is set', () => {
    const qr = deskQrFor(deskUrlFor({ id: BUSINESS.id, slug: null }));
    assert.equal(
      qr.payload,
      'https://chatsuki.vercel.app/desk/aaaaaaaa-1111-4000-8000-000000000001',
    );
  });

  it('produces a square matrix with a clear four-module quiet zone', () => {
    const qr = deskQrFor(deskUrlFor(BUSINESS));
    assert.equal(qr.modules.length, qr.size);
    for (const row of qr.modules) assert.equal(row.length, qr.size);
    for (let i = 0; i < qr.size; i += 1) {
      for (let b = 0; b < 4; b += 1) {
        assert.equal(qr.modules[b][i], false);
        assert.equal(qr.modules[qr.size - 1 - b][i], false);
        assert.equal(qr.modules[i][b], false);
        assert.equal(qr.modules[i][qr.size - 1 - b], false);
      }
    }
  });

  it('is deterministic and changes when the slug changes', () => {
    const a = deskQrFor(deskUrlFor(BUSINESS));
    const b = deskQrFor(deskUrlFor(BUSINESS));
    const c = deskQrFor(deskUrlFor({ ...BUSINESS, slug: 'kape-kalma-2' }));
    assert.deepEqual(a.modules, b.modules);
    assert.notDeepEqual(a.modules, c.modules);
  });

  it('renders a non-empty SVG path inside the viewBox', () => {
    const qr = deskQrFor(deskUrlFor(BUSINESS));
    const path = deskQrSvgPath(qr);
    assert.ok(path.length > 0);
    assert.ok(path.startsWith('M'));
    const coords = [...path.matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g)];
    assert.ok(coords.length > 0);
    for (const [, x, y, run] of coords) {
      assert.ok(Number(x) + Number(run) <= qr.size);
      assert.ok(Number(y) < qr.size);
    }
  });

  it('card prints slug and typed URL, with no payment QR anywhere', () => {
    const dashboard = readFileSync(
      new URL('../components/dashboard/RealDashboard.tsx', import.meta.url),
      'utf8',
    );
    assert.ok(dashboard.includes('qr-standee-card'));
    assert.ok(dashboard.includes('deskQrFor(url)'));
    assert.ok(!/gcash|maya|payment qr/i.test(dashboard.slice(dashboard.indexOf('qr-standee-card') - 2000, dashboard.indexOf('qr-standee-card') + 2000)));
  });
});

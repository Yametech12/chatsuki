import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/*
  GT-320 routing pins (audit item N1, soft 404).

  Background: until GT-320, vercel.json carried an SPA catch-all
  rewrite that sent every unknown path to /index.html, so a junk URL
  returned HTTP 200 with the app shell (a soft 404) and the React
  not-found view rendered inside it. The app has no path-based client
  routes: login and dashboard are state views that live at the root
  (see KNOWN_PATHS in src/App.tsx, which knows only "/" and
  "/index.html"), the OAuth return target is the site origin, and the
  only externally shared paths are "/" and "/desk/:slug".

  The GT-320 fix removes the catch-all rewrite so genuinely unknown
  paths fall through to a true 404, and ships a branded static
  public/404.html, which Vercel serves with a 404 status for
  unmatched paths. These tests pin that wiring so the catch-all
  cannot quietly come back, and so the real routes cannot be broken
  by a future routing edit.

  GT-332 (D1) revisits this pin on purpose: the Design Auditor found
  the branded in-app 404 view in src/App.tsx never renders, because
  the SPA fallback rewrite its comment claims does not exist. GT-332
  adds a fallback rewrite (the documented named-parameter lookahead
  /:path((?!api/).*), last in the array) so unknown paths reach the
  SPA entry and render the branded in-app 404. That is a deliberate
  trade against GT-320: unknown paths return HTTP 200 with the
  in-app 404 instead of a true 404, and public/404.html is no longer
  served for them. The fallback changed shape twice on the way here:
  a bare-group lookahead was rejected by Vercel (400
  invalid_rewrite), and the documented SPA catch-all /(.*) that
  replaced it swallowed the dynamic /api/agent route live (GET
  /api/agent/bookings returned the SPA shell), because the dynamic
  route is not matched by the filesystem check. The named-parameter
  lookahead excludes /api in the pattern itself, which is the second
  layer the catch-all lacked; the specific rewrites (/desk,
  /developers, /privacy, /terms) sit before it and win by
  first-match order, and Vercel serves files and functions before
  applying rewrites. The /api exclusion is verified live after
  deploy (fetch a real /api route and confirm JSON, not the SPA
  shell); if that check fails, remove the fallback and restore the
  GT-320 pins below. If the true-404 behavior is ever wanted back,
  remove the fallback rewrite and restore the GT-320 pins below.
*/

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function readRepoFile(path: string): string {
  return readFileSync(join(repoRoot, path), 'utf8');
}

interface RewriteRule {
  source: string;
  destination: string;
}

interface HeaderRule {
  source: string;
  headers: { key: string; value: string }[];
}

const vercel = JSON.parse(readRepoFile('vercel.json')) as {
  rewrites?: RewriteRule[];
  headers?: HeaderRule[];
};

const rewrites = vercel.rewrites ?? [];

test('GT-332: the only rewrite to the SPA entry is the named-parameter lookahead fallback, last in the array', () => {
  const spaRules = rewrites.filter((rule) => rule.destination === '/index.html');
  assert.equal(spaRules.length, 1, 'exactly one rewrite must send paths to the SPA entry');
  assert.equal(
    rewrites[rewrites.length - 1]?.destination,
    '/index.html',
    'the SPA fallback rewrite must be last so the specific rewrites win',
  );
  const source = spaRules[0]?.source ?? '';
  assert.equal(
    source,
    '/:path((?!api/).*)',
    'the fallback must be the documented named-parameter lookahead excluding /api: the bare-group lookahead was rejected by Vercel with 400 invalid_rewrite, and the catch-all /(.*) that replaced it swallowed the dynamic /api/agent route live',
  );
  /* The /api exclusion lives in the pattern, not in a regex this
     test can exercise: the source contains the path-to-regexp
     parameter :path, so it is asserted as an exact string above.
     Whether Vercel honors the exclusion is verified live after
     deploy (fetch a real /api route and confirm JSON, not the SPA
     shell). Real files are served before rewrites by Vercel's
     filesystem check, and the specific rewrites before the fallback
     win by first-match order. */
  const before = rewrites.slice(0, -1).map((rule) => rule.destination);
  assert.ok(before.includes('/desk.html'), 'the desk rewrites must sit before the fallback');
  assert.ok(before.includes('/developers.html'), 'the developers rewrite must sit before the fallback');
  assert.ok(before.includes('/privacy.html'), 'the privacy rewrite must sit before the fallback');
  assert.ok(before.includes('/terms.html'), 'the terms rewrite must sit before the fallback');
});

test('GT-320: the only rewrites are the desk, developers, privacy, and terms routes, and the GT-332 SPA fallback', () => {
  assert.deepEqual(
    rewrites.map((rule) => `${rule.source} -> ${rule.destination}`).sort(),
    [
      '/:path((?!api/).*) -> /index.html',
      '/desk -> /desk.html',
      '/desk/:id -> /desk.html',
      '/developers -> /developers.html',
      '/privacy -> /privacy.html',
      '/terms -> /terms.html',
    ],
    'the desk page, desk links, developers page, and legal pages are real routes and their rewrites must stay exactly as they are (GT-332 added the privacy and terms routes and the SPA fallback as the last entry and revisited this pin with them, as the GT-320 note requires)',
  );
});

test('GT-320: the security headers stay configured for all routes', () => {
  const allRoutes = (vercel.headers ?? []).find((rule) => rule.source === '/(.*)');
  assert.ok(allRoutes, 'a headers block for /(.*) must exist');
  const keys = allRoutes.headers.map((header) => `${header.key}: ${header.value}`).sort();
  assert.deepEqual(keys, [
    "Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://mojbuyhrhezrtgzljpnh.supabase.co wss://mojbuyhrhezrtgzljpnh.supabase.co; object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
    'Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
    'Referrer-Policy: strict-origin-when-cross-origin',
    'X-Content-Type-Options: nosniff',
    'X-Frame-Options: SAMEORIGIN',
  ]);
});

test('GT-320: the real entry files the router depends on still exist', () => {
  for (const path of ['index.html', 'public/desk.html', 'public/404.html', 'public/developers.html']) {
    assert.ok(existsSync(join(repoRoot, path)), `${path} must exist`);
  }
});

test('GT-320: the static 404 page is branded, links home, and carries no em dash', () => {
  const notFound = readRepoFile('public/404.html');
  assert.ok(notFound.includes('Chatsuki'), 'the 404 page must carry the Chatsuki brand');
  assert.ok(
    notFound.includes('This page could not be found'),
    'the 404 page must use the same heading as the in-app not-found view',
  );
  assert.ok(notFound.includes('href="/"'), 'the 404 page must link back to the home page');
  assert.equal(notFound.includes('—'), false, 'no em dash character anywhere');
});

test('GT-328: the developers page presents the Agent API and MCP connector, with no em dash and no pricing claim', () => {
  const page = readRepoFile('public/developers.html');
  assert.ok(page.includes('Chatsuki'), 'the developers page must carry the Chatsuki brand');
  for (const endpoint of [
    'GET /api/agent/availability',
    'GET /api/agent/bookings',
    'POST /api/agent/bookings',
    'GET /api/agent/orders',
    'GET /api/agent/leads',
    'https://chatsuki.vercel.app/api/agent/mcp',
    'get_availability',
    'create_booking',
    'Authorization: Bearer',
  ]) {
    assert.ok(page.includes(endpoint), `the developers page must name ${endpoint}`);
  }
  assert.equal(page.includes('—'), false, 'no em dash character anywhere');
  /* The owner has not decided whether the Agent API is included in
     a setup price or an add-on, so the page must make no pricing
     claim about it at all. */
  for (const claim of ['included in the', 'free API', '₱', 'add-on price']) {
    assert.equal(
      page.includes(claim),
      false,
      `the developers page must not carry the pricing claim fragment "${claim}"`,
    );
  }
});

test('GT-328: the landing footer and the client dashboard both link to the developers page', () => {
  const landing = readRepoFile('src/components/StillSpaceLanding.tsx');
  assert.ok(
    landing.includes('href="/developers"'),
    'the landing footer must link to /developers',
  );
  const dashboard = readRepoFile('src/components/dashboard/RealDashboard.tsx');
  assert.ok(
    dashboard.includes('href="/developers"'),
    'the dashboard Agent API panel must link to /developers',
  );
});

test('GT-320: the app still knows only the root as a page path (login and dashboard are state views)', () => {
  const app = readRepoFile('src/App.tsx');
  assert.ok(
    app.includes("const KNOWN_PATHS = new Set(['/', '/index.html']);"),
    'if real path-based client routes are ever added, this pin and vercel.json must be revisited together',
  );
});

test('GT-335 F-03: a cold-load deep link scrolls to its section on mount', () => {
  const app = readRepoFile('src/App.tsx');
  assert.ok(
    app.includes('const target = document.getElementById(id);'),
    'App has no scroll-to-hash target lookup',
  );
  assert.ok(
    app.includes("target.scrollIntoView({ behavior: 'instant' as ScrollBehavior })"),
    'App does not scroll the hash target into view',
  );
  /* OAuth hashes carry error parameters and must never be treated
     as a section id. */
  assert.ok(
    app.includes("id.includes('=') || id.includes('&')"),
    'the hash scroll does not guard against OAuth error hashes',
  );
});

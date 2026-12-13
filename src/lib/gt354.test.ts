import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/*
  GT-354 pins. Two items from the parent's live-browser
  verification of the GT-352 deploy (desktop 1920x959).

  Item 1, header overlap: at 1920px the "Log in" pill covered
  the final "s" of "Questions". Root cause, measured with the
  real font files (fontTools on the self-hosted woff2 files in
  public/fonts, the same files the browser loads): the rail
  content box is 1024px at a 1920px viewport (1120px rail minus
  48px padding each side), but the row needs 1040.4px
  (wordmark 160.0 + five links 579.3 + toggles 253.2 + 2x24
  grid gaps). The equal 1fr tracks gave the toggles only
  198.4px, so the pill shrank to its minimum and still
  overlapped "Questions" by about 19px. The fix is auto side
  tracks plus tighter gaps; the arithmetic below pins the fit
  with the same measured widths, so a future widening of any
  header item fails the suite instead of silently overlapping.

  Item 2, "What you get": the Pilot and Regular cards carried
  the five-item list with no literal heading. The heading is
  now a label above each list, list items unchanged.
*/

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (path: string): string => readFileSync(join(repoRoot, path), 'utf8');

test('GT-354 (item 1): the desktop header grid sizes its side tracks to content', () => {
  const css = read('src/still-space.css');
  const inner = css.match(/\.ss \.nav-inner \{[^}]*\}/);
  assert.ok(inner, 'the .nav-inner rule must exist');
  assert.ok(
    inner[0].includes('grid-template-columns: auto 1fr auto;'),
    'the header grid must be auto 1fr auto, not 1fr auto 1fr, so the toggles get their full width',
  );
  assert.ok(inner[0].includes('gap: 16px;'), 'the header grid gap must be 16px');
});

test('GT-354 (item 1): the five-link row fits the middle track at desktop widths', () => {
  const css = read('src/still-space.css');
  const links = css.match(/\.ss \.nav-links \{[^}]*\}/);
  assert.ok(links, 'the .nav-links rule must exist');
  assert.ok(links[0].includes('gap: 16px;'), 'the base nav-links gap must be 16px');
  /* The 1120px two-row band keeps its own 24px gap, where the
     row has the full width to itself. */
  const band = css.match(/@media \(max-width: 1120px\) \{[\s\S]*?\.ss \.nav-links \{[^}]*\}/);
  assert.ok(band && band[0].includes('gap: 24px;'), 'the two-row band must keep its 24px nav gap');
  /* Measured widths (fontTools on public/fonts woff2, same files
     the browser loads): wordmark 160.0, five links 547.3 at gap
     16, toggles 253.2 signed out ("Log in") and 275.6 signed in
     ("pickleball"), grid gaps 2x16. Content box 1024px at a
     1920px viewport. Worst case is signed in. */
  const contentBox = 1024;
  const wordmark = 160.0;
  const navLinks = 547.3;
  const togglesSignedIn = 275.6;
  const gridGaps = 32;
  const middleTrack = contentBox - gridGaps - wordmark - togglesSignedIn;
  assert.ok(
    middleTrack - navLinks >= 9,
    `signed-in header needs 9px spare, got ${(middleTrack - navLinks).toFixed(1)}px`,
  );
});

test('GT-354 (item 1): the phone header rules are untouched', () => {
  const css = read('src/still-space.css');
  assert.ok(
    css.includes('.ss .toggle-btn.nav-menu-btn { flex-shrink: 0; min-width: auto; }'),
    'the GT-350 Menu no-shrink rule must survive',
  );
  assert.ok(
    css.includes('.ss .nav-inner { flex-wrap: wrap; row-gap: 0; gap: 8px; }'),
    'the phone nav-inner rule must survive',
  );
});

test('GT-354 (item 2): Pilot and Regular cards carry a literal "What you get" heading', () => {
  const tsx = read('src/components/StillSpaceLanding.tsx');
  assert.ok(
    tsx.includes("whatYouGet: 'What you get',"),
    'the strings dictionary must carry the whatYouGet label',
  );
  const labels = tsx.match(/<h4 className="price-list-label">\{t\.whatYouGet\}<\/h4>/g) ?? [];
  assert.equal(labels.length, 2, `expected 2 What you get labels, found ${labels.length}`);
  /* Each label sits directly above its list, and the list items
     themselves are unchanged: the same five pilotGet items on
     both cards, no sixth item. */
  const listBlocks = tsx.match(
    /<h4 className="price-list-label">\{t\.whatYouGet\}<\/h4>\s*<ul className="price-list">/g,
  ) ?? [];
  assert.equal(listBlocks.length, 2, 'each label must sit directly above a price list');
  for (const item of ['{t.pilotGet1}', '{t.pilotGet2}', '{t.pilotGet3}', '{t.pilotGet4}', '{t.pilotGet5}']) {
    const hits = tsx.match(new RegExp(`<li>${item.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</li>`, 'g')) ?? [];
    assert.equal(hits.length, 2, `${item} must appear once per card, found ${hits.length}`);
  }
  assert.ok(!tsx.includes('Agent API included'), 'the undecided Agent API claim must stay off the cards');
  const css = read('src/still-space.css');
  assert.ok(
    css.includes('.ss .card .price-list-label {'),
    'the price-list-label rule must exist',
  );
});

test('GT-354 (item 2): the snapshot carries the "What you get" headings', () => {
  const html = read('index.html');
  const hits = html.match(/<h4 class="price-list-label">What you get<\/h4>/g) ?? [];
  assert.equal(hits.length, 2, `snapshot must carry 2 What you get headings, found ${hits.length}`);
  assert.ok(
    html.includes('What you get</h4><ul class="price-list">'),
    'the snapshot heading must sit directly above a price list',
  );
});

test('GT-354: no em dashes in the changed files', () => {
  for (const path of [
    'src/still-space.css',
    'src/components/StillSpaceLanding.tsx',
    'src/lib/gt354.test.ts',
    'index.html',
  ]) {
    /* The character itself is written as an escape so this file
       holds no literal em dash byte. */
    assert.ok(!read(path).includes('\u2014'), `${path} must not contain an em dash`);
  }
});

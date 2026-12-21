import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { matchTopic } from '../utils/siteBot';

/*
  Design audit guards. The palette claims in the CSS comments ("measures
  AA") are only true while the numbers are, so these tests read the real
  tokens from the stylesheets and compute WCAG contrast. They also pin
  the three fixes from the design audit: form fields use a field-edge
  token (3:1) rather than the decorative hairline (1.25:1), no landing
  text is smaller than 12px, and no control falls back to a border-only
  focus indicator.
*/

const root = process.cwd();
const read = (path: string): string => readFileSync(join(root, path), 'utf8');

function luminance(hex: string): number {
  const channel = (i: number): number => {
    const c = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

function themeTokens(css: string): Record<string, string> {
  /* Light @theme tokens only: the dark prefers-color-scheme block
     redeclares the same names later in the file, and last-wins
     parsing would grade the light accent on the dark canvas. */
  const theme = css.slice(css.indexOf('@theme'), css.indexOf('@media (prefers-color-scheme: dark)'));
  const tokens: Record<string, string> = {};
  for (const m of theme.matchAll(/--color-([a-z-]+):\s*(#[0-9A-Fa-f]{6})\s*;/g)) {
    tokens[m[1]!] = m[2]!;
  }
  return tokens;
}

function customProps(css: string): Record<string, string> {
  const props: Record<string, string> = {};
  for (const m of css.matchAll(/--([a-z-]+):\s*(#[0-9A-Fa-f]{6})\s*;/g)) {
    props[m[1]!] = m[2]!;
  }
  return props;
}

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(join(root, dir))) {
    const rel = `${dir}/${name}`;
    if (statSync(join(root, rel)).isDirectory()) sourceFiles(rel, out);
    else if (rel.endsWith('.tsx') && !rel.includes('.test.')) out.push(rel);
  }
  return out;
}

const T = themeTokens(read('src/index.css'));
const GROUNDS = ['canvas', 'card', 'surface'] as const;

test('app text tokens meet AA (4.5:1) on every ground they sit on', () => {
  for (const ground of GROUNDS) {
    for (const text of ['ink', 'muted', 'accent', 'warning']) {
      const ratio = contrast(T[text]!, T[ground]!);
      assert.ok(ratio >= 4.5, `${text} on ${ground} is ${ratio.toFixed(2)}:1, under 4.5:1`);
    }
  }
});

test('text on the accent ground and on accent buttons meets AA', () => {
  assert.ok(contrast(T['accent-ink']!, T['accent']!) >= 4.5, 'accent-ink on accent');
  assert.ok(contrast(T['accent-ink']!, T['accent-hover']!) >= 4.5, 'accent-ink on accent-hover');
  assert.ok(contrast(T['on-accent']!, T['accent']!) >= 4.5, 'on-accent on accent');
  assert.ok(contrast(T['on-accent-muted']!, T['accent']!) >= 4.5, 'on-accent-muted on accent');
});

test('the field edge is a 3:1 UI component color, the hairline stays decorative', () => {
  for (const ground of GROUNDS) {
    const ratio = contrast(T['field']!, T[ground]!);
    assert.ok(ratio >= 3, `field edge on ${ground} is ${ratio.toFixed(2)}:1, under 3:1`);
  }
  assert.ok(contrast(T['line']!, T['canvas']!) < 3, 'line is expected to stay a soft hairline');
});

test('landing and desk tokens carry the same guarantees', () => {
  const ss = customProps(read('src/still-space.css'));
  for (const ground of [ss['paper']!, '#FAF8F5']) {
    assert.ok(contrast(ss['field']!, ground) >= 3, 'landing field edge');
  }
  assert.ok(contrast(ss['seal']!, ss['paper']!) >= 4.5, 'landing seal on paper');
  assert.ok(contrast(ss['indigo']!, ss['paper']!) >= 4.5, 'landing indigo on paper');

  const desk = customProps(read('public/desk.html'));
  assert.ok(contrast(desk['field']!, desk['paper']!) >= 3, 'desk field edge on paper');
  assert.ok(contrast(desk['field']!, desk['card']!) >= 3, 'desk field edge on card');
  assert.ok(contrast(desk['muted']!, desk['paper']!) >= 4.5, 'desk muted on paper');
});

test('brand-sky (2.8:1 on paper) is never used as text', () => {
  const offenders = sourceFiles('src').filter((f) => /\btext-brand-sky\b/.test(read(f)));
  assert.deepEqual(offenders, []);
});

test('no landing text is set below 12px', () => {
  const sizes = [...read('src/still-space.css').matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].map(
    (m) => Number(m[1]),
  );
  assert.ok(sizes.length > 0, 'no font sizes found, the pattern is stale');
  assert.deepEqual(
    sizes.filter((px) => px < 12),
    [],
  );
});

test('every text field uses the field edge and a visible focus ring', () => {
  const offenders: string[] = [];
  for (const file of sourceFiles('src')) {
    read(file)
      .split('\n')
      .forEach((line, i) => {
        if (!line.includes('focus:border-accent')) return;
        if (line.includes('border-line')) offenders.push(`${file}:${i + 1} uses the hairline border`);
        if (line.includes('focus:outline-none')) offenders.push(`${file}:${i + 1} removes the outline`);
      });
  }
  assert.deepEqual(offenders, []);

  const desk = read('public/desk.html');
  const fieldRules = desk.match(/(?:input\[type="text"\]|#booking-form textarea)\s*\{[^}]*\}/g) ?? [];
  assert.ok(fieldRules.length > 0, 'desk field rules not found, the pattern is stale');
  for (const rule of fieldRules) {
    if (rule.includes('border:')) assert.ok(rule.includes('var(--field)'), `desk rule: ${rule.slice(0, 60)}`);
  }
});

test('the demo placeholder is short enough to be read on a phone', () => {
  /* Measured in a real render: the stacked demo field has 227px of text
     room at 375px wide, and "Try: prices, how it works" is shorter than
     the 35-character GT-335 placeholder it replaces, so it still fits
     the 227px room. A longer hint belongs in the caption under the
     chat. */
  const match = read('src/components/StillSpaceLanding.tsx').match(/demoPlaceholder:\s*'([^']*)'/);
  assert.ok(match, 'demoPlaceholder not found, the pattern is stale');
  assert.ok(match[1]!.length <= 35, `placeholder is ${match[1]!.length} characters`);
  assert.ok(match[1]!.endsWith('...'), 'the demo placeholder must end with the trailing ellipsis');
});

test('GT-350 (S2): every demo placeholder suggestion is a question the demo answers', () => {
  /* GT-349 S2: the old placeholder suggested "hours" and "a booking",
     both of which hit the siteBot fallback, and "a price", which
     returned Chatsuki pilot pricing instead of the café price sheet
     the sub promised. The placeholder may only name queries the
     matcher answers, so each comma-separated suggestion must resolve
     to a real topic. */
  const landing = read('src/components/StillSpaceLanding.tsx');
  const match = landing.match(/demoPlaceholder:\s*'([^']*)'/);
  assert.ok(match, 'demoPlaceholder not found, the pattern is stale');
  const suggestions = match[1]!
    .replace(/^Try:\s*/, '')
    .replace(/\.\.\.$/, '')
    .split(/,\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
  assert.ok(suggestions.length > 0, 'the placeholder names no suggestion');
  for (const suggestion of suggestions) {
    assert.notEqual(
      matchTopic(suggestion),
      null,
      `placeholder suggestion "${suggestion}" hits the fallback`,
    );
  }
  const sub = landing.match(/demoSub:\s*'([^']*)'/);
  assert.ok(sub, 'demoSub not found, the pattern is stale');
  assert.ok(
    sub[1]!.includes('answers about Chatsuki'),
    'the demo sub must say typed questions are answered about Chatsuki',
  );
  assert.ok(
    !sub[1]!.includes('price sheet'),
    'the demo sub must not promise answers from the café price sheet',
  );
});

test('the landing composer stacks on narrow phones so the field keeps its room', () => {
  const css = read('src/still-space.css');
  assert.match(
    css,
    /@media \(max-width: 480px\) \{[^}]*\.ss \.chat-composer \{ flex-direction: column; \}/,
  );
  assert.match(css, /\.ss \.card \.hero-desk-tag \{ align-self: flex-start; \}/);
});

test('the mobile Menu button stays hidden on desktop and returns on phones', () => {
  /* .ss .toggle-btn sets display: inline-flex later in the file, so a lone
     .nav-menu-btn rule loses and the button overlapped the nav links on
     every desktop width. Both states must use the two-class selector. */
  const css = read('src/still-space.css');
  assert.match(css, /\.ss \.toggle-btn\.nav-menu-btn \{ display: none; \}/);
  assert.match(css, /@media[^{]*\{[^@]*\.ss \.toggle-btn\.nav-menu-btn \{ display: inline-flex;/);
  assert.ok(!/\.ss \.nav-menu-btn \{/.test(css), 'a one-class rule would lose to .toggle-btn');
});

test('GT-350 (S1): the open phone menu takes its own full-width row below the header', () => {
  /* GT-349 S1: the mobile nav sat inside the nowrap .nav-inner row at
     640px and below, so opening it squeezed the header into a broken
     column (Menu clipped to "Men", links stacked on the right, sticky
     header ballooning to ~31% of the viewport). The row must wrap, the
     nav must take a full-width row of its own, and the Menu button
     must never shrink: it is also a .utility-pill, whose min-width: 0
     is what let it clip. */
  const css = read('src/still-space.css');
  const blockStart = css.indexOf('@media (max-width: 640px)');
  assert.ok(blockStart >= 0, 'the max-width 640px phone block is missing');
  const phoneBlock = css.slice(blockStart);
  assert.ok(
    phoneBlock.includes('.ss .nav-inner { flex-wrap: wrap; row-gap: 0; gap: 8px; }'),
    'the phone nav-inner must wrap so the open menu can take its own row',
  );
  const navRule = phoneBlock.match(/\.ss \.mobile-nav \{[^}]*\}/);
  assert.ok(navRule, 'the phone .mobile-nav rule is missing');
  assert.ok(navRule[0].includes('flex-basis: 100%'), 'the open menu must span the full row width');
  assert.ok(navRule[0].includes('order: 3'), 'the open menu must sit below the header row');
  assert.ok(
    phoneBlock.includes('.ss .toggle-btn.nav-menu-btn { flex-shrink: 0; min-width: auto; }'),
    'the Menu button must never shrink or clip',
  );
});

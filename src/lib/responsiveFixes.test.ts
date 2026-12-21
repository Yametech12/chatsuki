import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/*
  GT-289 responsive fix pins. Each test pins one numbered break from
  the Device and Rendering Tester BEFORE list (B1 to B5) to the exact
  rule that answers it, in the same file-content style as the
  brandAssets guards. The rendered geometry is verified separately
  by the auditor's AFTER table; these pins keep a future edit from
  silently dropping a fix.
*/

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function readRepoFile(path: string): string {
  return readFileSync(join(repoRoot, path), 'utf8');
}

test('B1: chat panel fits height-constrained viewports', () => {
  const css = readRepoFile('src/index.css');
  assert.ok(
    css.includes('@media (max-height: 500px)'),
    'index.css is missing the short-viewport media query',
  );
  assert.ok(
    css.includes('max-height: calc(100dvh - 1.5rem)'),
    'the chat panel height cap for short viewports is missing',
  );
  const widget = readRepoFile('src/components/ChatWidget.tsx');
  assert.ok(
    widget.includes('chat-panel'),
    'the chat panel section does not carry the chat-panel class',
  );
  assert.ok(
    widget.includes('min-h-0 flex-1 overflow-y-auto'),
    'the messages region cannot shrink inside the panel (min-h-0 missing)',
  );
  assert.ok(
    widget.includes('chat-chips'),
    'the suggestion chips row does not carry the chat-chips class',
  );
});

test('B2: legal modal card is height-capped and scrolls internally', () => {
  const modal = readRepoFile('src/components/LegalModal.tsx');
  assert.ok(
    modal.includes('max-h-[calc(100dvh-2rem)]'),
    'the legal modal card is not height-capped',
  );
  assert.ok(
    modal.includes('overflow-y-auto'),
    'the legal modal card does not scroll internally',
  );
});

test('B3: desk form row fits 320px', () => {
  const desk = readRepoFile('public/desk.html');
  const ruleStart = desk.indexOf('input[type="text"] {');
  assert.ok(ruleStart >= 0, 'the desk text input rule is missing');
  const inputRule = desk.slice(ruleStart, desk.indexOf('}', ruleStart));
  assert.ok(
    inputRule.includes('min-width: 0;'),
    'the desk text input cannot shrink below min-content (min-width: 0 missing)',
  );
});

test('B4: hero spacing trim clears the chat launcher at phone widths', () => {
  const css = readRepoFile('src/still-space.css');
  assert.ok(
    css.includes('.ss #hero { padding-top: 20px; padding-bottom: 28px; }'),
    'the phone hero top padding trim is missing (GT-355: bottom trimmed to 28px, top stays 20px)',
  );
  assert.ok(
    css.includes('.ss .hero .eyebrow { margin-bottom: 12px; }'),
    'the phone hero eyebrow margin trim is missing (GT-355: 14px to 12px)',
  );
  assert.ok(
    css.includes('.ss .hero-sub { margin-bottom: 16px; }'),
    'the phone hero sub margin trim is missing (GT-355: 18px to 16px)',
  );
  // All three trims must sit inside the max-width 640px phone block
  // (the last block in the file), so none of them can leak to wider
  // viewports.
  const blockStart = css.indexOf('@media (max-width: 640px)');
  assert.ok(blockStart >= 0, 'the max-width 640px phone block is missing');
  const phoneBlock = css.slice(blockStart);
  for (const trim of [
    '.ss #hero { padding-top: 20px; padding-bottom: 28px; }',
    '.ss .hero .eyebrow { margin-bottom: 12px; }',
    '.ss .hero-sub { margin-bottom: 16px; }',
  ]) {
    assert.ok(
      phoneBlock.includes(trim),
      `the B4 trim is not scoped inside the max-width 640px block: ${trim}`,
    );
  }
});

test('B5: header wordmark tap area is at least 44px wide', () => {
  const css = readRepoFile('src/still-space.css');
  const ruleStart = css.indexOf('.ss .wordmark {');
  assert.ok(ruleStart >= 0, 'the wordmark rule is missing');
  const wordmarkRule = css.slice(ruleStart, css.indexOf('}', ruleStart));
  assert.ok(
    wordmarkRule.includes('min-width: 44px;'),
    'the wordmark link has no 44px minimum width',
  );
});

test('R1 (superseded by GT-304): hero CTAs sit in a row at phone widths, no launcher-lane indent', () => {
  const css = readRepoFile('src/still-space.css');
  const blockStart = css.indexOf('@media (max-width: 640px)');
  assert.ok(blockStart >= 0, 'the max-width 640px phone block is missing');
  const phoneBlock = css.slice(blockStart);
  assert.ok(
    !phoneBlock.includes('padding-right: 72px'),
    'the GT-289 launcher-lane indent is back in the phone block',
  );
  assert.ok(
    !phoneBlock.includes('.ss .hero-cta { flex-direction: column;'),
    'the phone hero CTA column is back (GT-304 keeps the row layout)',
  );
  assert.ok(
    phoneBlock.includes('.ss .hero-cta .btn { text-align: center; padding: 13px 18px; }'),
    'the phone hero CTA buttons lost their fitted row padding',
  );
});

test('GT-304 + Mission 12 improvement 5: the phone header fits the menu button, the wordmark text steps out', () => {
  const css = readRepoFile('src/still-space.css');
  const blockStart = css.indexOf('@media (max-width: 640px)');
  assert.ok(blockStart >= 0, 'the max-width 640px phone block is missing');
  const phoneBlock = css.slice(blockStart);
  assert.ok(
    phoneBlock.includes('.ss .toggle-btn.nav-menu-btn { display: inline-flex; min-height: 44px; }'),
    'the phone menu button is missing from the phone block',
  );
  assert.ok(
    phoneBlock.includes('.ss header .wordmark-text { display: none; }'),
    'the wordmark text no longer steps out to fit the phone menu button',
  );
});

test('GT-304: heading and demo-row reveal states are gated behind .reveal-armed', () => {
  const css = readRepoFile('src/still-space.css');
  assert.ok(
    css.includes('.ss.reveal-armed section .secnum'),
    'the clipped heading state is not gated behind .reveal-armed',
  );
  assert.ok(
    css.includes('.ss.reveal-armed .chat-frame .chat-row {'),
    'the hidden demo-row state is not gated behind .reveal-armed',
  );
  assert.ok(
    css.includes('.ss.reveal-armed section .secnum, .ss.reveal-armed section h2, .ss.reveal-armed section .sec-sub { clip-path: inset(0 0 100% 0);'),
    'the armed clipped heading state is missing',
  );
  assert.equal(
    (css.match(/inset\(0 0 100% 0\)/g) ?? []).length,
    1,
    'the hidden clip value appears somewhere besides the armed heading rule',
  );
  const landing = readRepoFile('src/components/StillSpaceLanding.tsx');
  assert.ok(
    landing.includes("root.classList.add('reveal-armed')"),
    'the landing never arms the reveal',
  );
  assert.ok(
    landing.includes("typeof IntersectionObserver === 'undefined'"),
    'the landing does not guard the reveal arming on the observer existing',
  );
});

test('GT-304: retired-theme classes are gone from index.css', () => {
  const css = readRepoFile('src/index.css');
  for (const dead of [
    '.btn-secondary',
    '.link-nav',
    '.card-interactive',
    '.card-lift',
    '.chip-toggle',
    '.focus-ring-brand',
    '.hero-photo-duotone',
    '.hero-glow-blue',
    '.hero-glow-purple',
    '.dot-grid',
    '.stage-card',
    '.bubble-num',
    '.link-underline',
    '.accent-ground',
    '.type-caret',
    '.hero-glow-breathe',
    '.chip-pop',
    '--shadow-stage',
    '@keyframes chatsuki-caret',
    '@keyframes chatsuki-breathe',
    '@keyframes chatsuki-chip-pop',
  ]) {
    assert.ok(!css.includes(dead), `index.css still carries the retired rule: ${dead}`);
  }
});

test('GT-304 laptop pass: hero fits short viewports and the desk card clears the greeting', () => {
  const css = readRepoFile('src/still-space.css');
  assert.ok(
    css.includes('.ss #hero { padding-top: 48px; padding-bottom: 48px; }'),
    'the tightened hero padding is missing (GT-355: fixed 48px/48px, tighter than the old clamps at 1280px)',
  );
  assert.ok(
    css.includes('.ss .hero-side { padding-top: 16px; }'),
    'the hero side column still starts pushed down',
  );
  assert.ok(
    !css.includes('padding-top: 84px'),
    'the 84px hero-side push is back (it drove the desk card into the greeting)',
  );
  const indexCss = readRepoFile('src/index.css');
  assert.ok(
    indexCss.includes('@media (max-height: 760px)'),
    'index.css is missing the short-viewport greeting compaction',
  );
  assert.ok(
    indexCss.includes('.chat-greeting {'),
    'the greeting compaction rule is missing',
  );
  const widget = readRepoFile('src/components/ChatWidget.tsx');
  assert.ok(
    widget.includes('chat-greeting bubble-in'),
    'the greeting bubble does not carry the chat-greeting class',
  );
});

test('GT-304: desk.html loads the self-hosted fonts and the warm palette tokens', () => {
  const desk = readRepoFile('public/desk.html');
  assert.ok(desk.includes('@font-face'), 'desk.html declares no self-hosted fonts');
  assert.ok(
    desk.includes('url("/fonts/fraunces-600.woff2")'),
    'desk.html does not load the Fraunces display voice',
  );
  assert.ok(
    desk.includes('url("/fonts/jakarta-400.woff2")'),
    'desk.html does not load the Plus Jakarta Sans text voice',
  );
  assert.ok(desk.includes('--paper: #F8F6F1;'), 'desk.html lost the base canvas token');
  assert.ok(desk.includes('--card: #FAF8F5;'), 'desk.html lost the raised paper token');
  assert.ok(desk.includes('--ink: #1C1B18;'), 'desk.html lost the ink token');
  assert.ok(desk.includes('--line: #E2DDD2;'), 'desk.html lost the hairline token');
  assert.ok(desk.includes('--seal: #B83A2D;'), 'desk.html lost the accent token');
  assert.ok(
    desk.includes('font-family: "Plus Jakarta Sans"'),
    'desk.html body text is not on the product text voice',
  );
});

test('GT-342 L-01: the phone hero puts the desk card above the gloss and notes by DOM order', () => {
  const landing = readRepoFile('src/components/StillSpaceLanding.tsx');
  /* The desk card precedes the notes block in the DOM: the gloss,
     pilot note, and cite live inside .hero-notes after .hero-side,
     and none of them sits inside .hero-copy any more. */
  const deskAt = landing.indexOf('className="hero-desk"');
  const notesAt = landing.indexOf('className="hero-notes"');
  assert.ok(deskAt >= 0, 'the hero desk card is missing from the landing');
  assert.ok(notesAt >= 0, 'the hero notes block is missing from the landing');
  assert.ok(deskAt < notesAt, 'the desk card must precede the notes block in the DOM');
  const copySlice = landing.slice(
    landing.indexOf('className="hero-copy"'),
    landing.indexOf('className="hero-side"'),
  );
  for (const node of ['heroGloss', 'heroNoteA', 'heroCite']) {
    assert.ok(!copySlice.includes(node), `the ${node} node is still inside .hero-copy`);
  }
  const notesSlice = landing.slice(notesAt, landing.indexOf('className="vertical-col"'));
  for (const node of ['heroGloss', 'heroNoteA', 'heroCite']) {
    assert.ok(notesSlice.includes(node), `the ${node} node is missing from .hero-notes`);
  }
  const css = readRepoFile('src/still-space.css');
  /* The notes block takes column 1 under the copy on desktop, and
     the grid row gap spaces it, so the gloss drops its own margin
     there and keeps it only in the phone block. */
  assert.ok(
    css.includes('.ss .hero-notes { grid-column: 1; }'),
    'the notes block is not placed in column 1 under the copy',
  );
  assert.ok(
    css.includes('.ss .hero-notes .hero-gloss { margin-top: 0; }'),
    'the gloss keeps a double top margin on desktop (row gap plus own margin)',
  );
  const blockStart = css.indexOf('@media (max-width: 640px)');
  assert.ok(blockStart >= 0, 'the max-width 640px phone block is missing');
  const phoneBlock = css.slice(blockStart);
  /* No display:contents or order shuffle any more: DOM order is
     the visual order, so the old GT-335 reorder rules must be gone. */
  for (const dead of [
    '.ss .hero-copy { display: contents; }',
    '.ss .hero-side { order: 6; }',
    '.ss .hero-gloss { order: 7; }',
    '.ss .hero-note { order: 8; }',
    '.ss .hero-note.hero-cite { order: 9; }',
  ]) {
    assert.ok(!phoneBlock.includes(dead), `the retired phone reorder rule is back: ${dead}`);
  }
  /* The desk card moves above the mascot inside .hero-side on
     phones, and the gloss keeps its top margin in the gapless
     flex column (GT-355: 32px to 20px). */
  for (const rule of [
    '.ss .hero-side .hero-desk { order: 1; }',
    '.ss .hero-side .mascot-wrap { order: 2; }',
    '.ss .hero-notes .hero-gloss { margin-top: 20px; }',
  ]) {
    assert.ok(phoneBlock.includes(rule), `the phone hero rule is missing: ${rule}`);
  }
  /* Desktop keeps the grid: no flex hero rule may sit outside the
     phone block, or the desktop side column would lose its place. */
  assert.ok(
    !css.slice(0, blockStart).includes('.ss .hero { display: flex;'),
    'the flex hero leaked out of the phone block onto desktop',
  );
});

test('GT-335 F-04 and F-05: the eyebrow is one line at 390px and the Pilot tag is a factual marker', () => {
  const landing = readRepoFile('src/components/StillSpaceLanding.tsx');
  const match = landing.match(/heroEyebrow:\s*'([^']*)'/);
  assert.ok(match, 'heroEyebrow not found, the pattern is stale');
  assert.equal(
    match[1],
    'Philippine Messenger front desk',
    'the eyebrow must be the shortened one-line form',
  );
  assert.ok(
    match[1]!.length <= 32,
    `the eyebrow is ${match[1]!.length} characters, too long to hold one line at 390px`,
  );
  assert.equal(
    landing.includes('Most popular'),
    false,
    'the unsourced "Most popular" tag is back',
  );
  assert.ok(landing.includes('Start here'), 'the "Start here" tag is missing');
});

test('GT-335 F-07: the h1 clamp minimum is 3rem', () => {
  const css = readRepoFile('src/still-space.css');
  assert.ok(
    css.includes('font-size: clamp(3rem, 2rem + 4.2vw, 3.875rem)'),
    'the h1 clamp minimum is not 3rem',
  );
  assert.ok(
    !css.includes('clamp(2.875rem, 2rem + 4.2vw, 3.875rem)'),
    'the old 2.875rem h1 clamp minimum is back',
  );
});

test('GT-335 F-06 and F-08: the landing carries the press token and the demo frame announces answers', () => {
  const css = readRepoFile('src/still-space.css');
  assert.ok(
    css.includes('--ease-press: cubic-bezier(0.22, 1, 0.36, 1);'),
    'the landing stylesheet does not carry the --ease-press token',
  );
  assert.ok(
    css.includes('--default-transition-timing-function: var(--ease-press);'),
    'landing utility transitions do not resolve through the press curve',
  );
  const landing = readRepoFile('src/components/StillSpaceLanding.tsx');
  assert.ok(
    landing.includes('className="chat-frame" aria-live="polite"'),
    'the demo chat frame does not carry aria-live polite',
  );
});

test('GT-335 F-10: the static landing snapshot in index.html matches the React hero', () => {
  const html = readRepoFile('index.html');
  const landing = readRepoFile('src/components/StillSpaceLanding.tsx');
  /* The snapshot is taken from the React render, so its hero strings
     must be the component's own strings; a copy change in the
     component that the snapshot does not follow fails here instead
     of silently going stale. */
  for (const key of ['heroH1', 'heroEyebrow', 'heroStatement', 'heroSub', 'demoPlaceholder']) {
    /* GT-352: the pattern reads through an escaped quote (the H1
       carries "shop\'s"), so the capture allows backslash escapes
       and unescapes them before comparing with the snapshot. */
    const match = landing.match(new RegExp(`${key}:\\s*'((?:[^'\\\\]|\\\\.)*)'`));
    assert.ok(match, `${key} not found in StillSpaceLanding.tsx, the pattern is stale`);
    const value = match[1]!.replace(/\\'/g, "'");
    assert.ok(html.includes(value), `the index.html snapshot does not carry ${key}: ${value}`);
  }
  assert.ok(html.includes('Start here'), 'the snapshot does not carry the "Start here" tag');
  /* No JS-added reveal state may survive in the snapshot: with
     JavaScript off nothing adds in-view, so a clipped heading
     would stay clipped forever. */
  assert.equal(html.includes('reveal-armed'), false, 'the snapshot carries reveal-armed');
  assert.equal(html.includes('in-view'), false, 'the snapshot carries in-view');
});

test('GT-342 L-07: the pinned prices, FAQ cost line, hero subcopy, and shortened statement', () => {
  /* Grounded prices (job record): Pilot P5,500 one-time, P2,750
     deposit, P2,750 balance at walkthrough, Regular P12,000
     one-time, zero monthly fees. The facts live in one module and
     every surface renders them through formatPeso, so a price
     change in exactly one place fails here instead of drifting. */
  const facts = readRepoFile('src/lib/businessFacts.ts');
  for (const line of [
    'export const PILOT_PRICE_PHP = 5500;',
    'export const PILOT_DEPOSIT_PHP = 2750;',
    'export const PILOT_BALANCE_PHP = 2750;',
    'export const REGULAR_PRICE_PHP = 12000;',
  ]) {
    assert.ok(facts.includes(line), `businessFacts.ts lost the pinned price: ${line}`);
  }
  const landing = readRepoFile('src/components/StillSpaceLanding.tsx');
  /* The FAQ cost line renders all three prices from the facts. */
  assert.ok(
    landing.includes(
      'faqA2: `The Pilot is ${formatPeso(PILOT_PRICE_PHP)} one-time. You can hold a pilot slot with a ${formatPeso(PILOT_DEPOSIT_PHP)} deposit. The Regular setup is ${formatPeso(REGULAR_PRICE_PHP)} one-time.`',
    ),
    'the FAQ cost line no longer states the pinned prices',
  );
  /* The deposit card renders the balance, and the pilot CTA renders
     the pilot price; neither is a hard-coded string. */
  assert.ok(
    landing.includes('formatPeso(PILOT_BALANCE_PHP)'),
    'the deposit card no longer renders the pinned balance',
  );
  assert.ok(
    landing.includes('priceCta1: `Start the ${formatPeso(PILOT_PRICE_PHP)} pilot`'),
    'the pilot CTA no longer renders the pinned pilot price',
  );
  /* The rendered FAQ answer in the index.html snapshot carries the
     three prices as plain text. */
  const html = readRepoFile('index.html');
  assert.ok(
    html.includes('The Pilot is ₱5,500 one-time. You can hold a pilot slot with a ₱2,750 deposit. The Regular setup is ₱12,000 one-time.'),
    'the snapshot FAQ answer does not carry the pinned prices',
  );
  /* The hero subcopy, trimmed by L-01: the answer, book, and save
     jobs plus the 15-minute part, with no repeated front-desk
     definition. */
  const subMatch = landing.match(/heroSub:\s*'([^']*)'/);
  assert.ok(subMatch, 'heroSub not found, the pattern is stale');
  assert.equal(
    subMatch[1],
    'Chatsuki is built to answer your customers on Messenger, book their table or order, and save the lead to your dashboard. Your part takes about 15 minutes.',
    'the hero subcopy changed from the pinned L-01 trim',
  );
  assert.ok(
    html.includes(subMatch[1]!),
    'the index.html snapshot does not carry the trimmed hero subcopy',
  );
  /* The shortened statement (L-02): one line at 390px, same meaning
     as the 53-character form (who Chatsuki is for, on Messenger). */
  const statementMatch = landing.match(/heroStatement:\s*'([^']*)'/);
  assert.ok(statementMatch, 'heroStatement not found, the pattern is stale');
  assert.equal(
    statementMatch[1],
    'For shops on Messenger.',
    'the hero statement changed from the pinned L-02 short form',
  );
  /* Measured one-line boundary at 390px (26px Fraunces 500 in the
     342px rail): 26 characters is the widest fitting form
     ('For any shop on Messenger.', 337.4px); the pinned 23-character
     form measures 299.2px. The first L-02 draft ('For local
     businesses on Messenger.', 34 characters) wrapped to two lines
     in a real render, so the auditor's 40-character estimate does
     not hold for this face. */
  assert.ok(
    statementMatch[1]!.length <= 26,
    `the statement is ${statementMatch[1]!.length} characters, too long to hold one line at 390px`,
  );
  assert.ok(
    html.includes(statementMatch[1]!),
    'the index.html snapshot does not carry the shortened statement',
  );
});

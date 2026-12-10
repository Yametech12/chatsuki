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
    css.includes('.ss #hero { padding-top: 20px; }'),
    'the phone hero top padding trim is missing',
  );
  assert.ok(
    css.includes('.ss .hero .eyebrow { margin-bottom: 14px; }'),
    'the phone hero eyebrow margin trim is missing',
  );
  assert.ok(
    css.includes('.ss .hero-sub { margin-bottom: 18px; }'),
    'the phone hero sub margin trim is missing',
  );
  // All three trims must sit inside the max-width 640px phone block
  // (the last block in the file), so none of them can leak to wider
  // viewports.
  const blockStart = css.indexOf('@media (max-width: 640px)');
  assert.ok(blockStart >= 0, 'the max-width 640px phone block is missing');
  const phoneBlock = css.slice(blockStart);
  for (const trim of [
    '.ss #hero { padding-top: 20px; }',
    '.ss .hero .eyebrow { margin-bottom: 14px; }',
    '.ss .hero-sub { margin-bottom: 18px; }',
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
    css.includes('.ss #hero { padding-top: clamp(32px, 4.5vw, 64px); padding-bottom: clamp(40px, 5vw, 72px); }'),
    'the tightened hero padding is missing',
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

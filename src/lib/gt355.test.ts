import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/*
  GT-355 pins. Owner order Dec 13, 2026: the white/paper background
  behind the landing page text blocks is far larger than the text.
  Every changed spacing value is pinned here, desktop and phone,
  plus the two floors the audit named (pricing card phone sides
  never below 20px, hero phone top never below 20px).

  Two audit corrections are pinned, not applied:
  - The audit claimed .scroll-fill carries margin var(--block-gap)
    0 0 (56px top). It never did, on either tree: the rule is
    margin: 0 auto, and its spacing comes from the surrounding
    sections' --section-pad, which this pass cuts. Adding a
    32px top margin would ADD space, not remove it.
  - The audit's wrap side padding proposal (48px to 32px desktop)
    is skipped: it widens the rail and invalidates GT-354's
    measured header fit (1024px content box at 1920px). The
    coordinator decides it separately.
*/

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (path: string): string => readFileSync(join(repoRoot, path), 'utf8');

/* The text after a media query header, so phone rules can be
   pinned without a brace-matching parser. */
const afterMedia = (css: string, query: string): string => {
  const at = css.indexOf(query);
  assert.ok(at >= 0, `${query} must exist`);
  return css.slice(at);
};

test('GT-355 (rank 1): section padding token is 72px desktop / 48px phone', () => {
  const css = read('src/still-space.css');
  assert.ok(
    css.includes('--section-pad: clamp(48px, 6vw, 72px);'),
    'the section-pad token must be clamp(48px, 6vw, 72px), not clamp(72px, 10vw, 128px)',
  );
  assert.ok(!css.includes('--section-pad: clamp(72px, 10vw, 128px);'), 'the old 128px token must be gone');
  /* Resolved: 6vw of 1920px is 115px, clamped to 72px; 6vw of
     360px is 21.6px, clamped to 48px. */
  assert.equal(Math.min(72, Math.max(48, 1920 * 0.06)), 72, 'desktop section padding resolves to 72px');
  assert.equal(Math.min(72, Math.max(48, 360 * 0.06)), 48, 'phone section padding resolves to 48px');
  assert.ok(css.includes('.ss section { padding: var(--section-pad) 0; }'), 'sections must still ride the token');
});

test('GT-355 (rank 6): head-to-content gap is 40px desktop / 32px phone', () => {
  const css = read('src/still-space.css');
  assert.ok(css.includes('--block-gap: 40px;'), 'the block-gap token must be 40px, not 56px');
  assert.ok(!css.includes('--block-gap: 56px;'), 'the old 56px token must be gone');
  const phone = afterMedia(css, '@media (max-width: 640px)');
  assert.ok(phone.includes('.ss { --block-gap: 32px; }'), 'the phone block must override the gap to 32px');
  /* All five uses still ride the token: steps, chat frame, cards,
     FAQ list, perspective stage. */
  for (const use of [
    '.ss .steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 32px; margin-top: var(--block-gap); }',
    'max-width: 680px; margin: var(--block-gap) 0 0;',
    '.ss .cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; margin-top: var(--block-gap); }',
    'gap: 28px 32px; margin-top: var(--block-gap); max-width: 960px;',
    'margin: var(--block-gap) auto 0;',
  ]) {
    assert.ok(css.includes(use), `block-gap use must survive: ${use.slice(0, 60)}`);
  }
});

test('GT-355 (rank 2): pricing card padding 28px 24px desktop, 24px 20px phone', () => {
  const css = read('src/still-space.css');
  const card = css.match(/\.ss \.card \{[^}]*\}/);
  assert.ok(card, 'the .card rule must exist');
  assert.ok(card[0].includes('padding: 28px 24px;'), 'desktop card padding must be 28px 24px, not 40px 32px');
  const phone = afterMedia(css, '@media (max-width: 640px)');
  const phoneCard = phone.match(/\.ss \.card \{ padding: (\d+)px (\d+)px; \}/);
  assert.ok(phoneCard, 'the phone card override must exist (none existed before this pass)');
  assert.equal(phoneCard[1], '24', 'phone card top padding must be 24px');
  /* Floor: phone sides never below 20px. The Pilot CTA wraps at
     360px and the audit keeps its label off the card edge. */
  assert.ok(Number(phoneCard[2]) >= 20, `phone card sides must be >= 20px, got ${phoneCard[2]}px`);
  assert.equal(phoneCard[2], '20', 'phone card sides must be exactly 20px');
});

test('GT-355 (rank 3): demo chat frame and head are tightened', () => {
  const css = read('src/still-space.css');
  const frame = css.match(/\.ss \.chat-frame \{[^}]*\}/);
  assert.ok(frame, 'the .chat-frame rule must exist');
  assert.ok(frame[0].includes('padding: 28px 24px 24px;'), 'desktop frame must be 28px 24px 24px, not 40px 36px 32px');
  const phone = afterMedia(css, '@media (max-width: 640px)');
  assert.ok(phone.includes('.ss .chat-frame { padding: 24px 16px 20px; }'), 'phone frame must be 24px 16px 20px');
  const head = css.match(/\.ss \.chat-head \{[^}]*\}/);
  assert.ok(head, 'the .chat-head rule must exist');
  assert.ok(head[0].includes('margin-bottom: 16px;'), 'chat head margin-bottom must be 16px, not 28px');
  assert.ok(head[0].includes('padding-bottom: 8px;'), 'chat head padding-bottom must be 8px, not 16px');
  /* 16 + 8 = 24px total under the head, down from 44px. */
  assert.ok(css.includes('.ss .chat-row { margin-bottom: 14px; }'), 'chat rows must be 14px apart, not 20px');
});

test('GT-355 (rank 4): footer padding, gaps, and signoff are tightened', () => {
  const css = read('src/still-space.css');
  assert.ok(css.includes('.ss footer { padding: 48px 0 32px; }'), 'desktop footer must be 48px 0 32px, not 72px 0 48px');
  assert.ok(
    css.includes('.ss .foot-top { display: flex; justify-content: space-between; gap: 32px; flex-wrap: wrap; }'),
    'foot-top gap must be 32px, not 48px',
  );
  assert.ok(css.includes('.ss .foot-links { display: flex; gap: 40px; }'), 'link-column gap must be 40px, not 56px');
  assert.ok(
    css.includes('.ss .foot-signoff { text-align: center; margin-top: 32px; }'),
    'signoff margin-top must be 32px, not 48px',
  );
  assert.ok(
    css.includes('gap: 16px; margin-bottom: 16px; }'),
    'foot close row margin-bottom must be 16px, not 24px',
  );
  const phone = afterMedia(css, '@media (max-width: 640px)');
  assert.ok(phone.includes('.ss footer { padding: 40px 0 28px; }'), 'phone footer must be 40px 0 28px');
  assert.ok(phone.includes('.ss .foot-top { gap: 28px; }'), 'phone foot-top gap must be 28px');
  assert.ok(
    phone.includes('.ss .foot-links { flex-wrap: wrap; gap: 24px 56px; }'),
    'phone link columns keep the 56px column gutter with a 24px row gap',
  );
  assert.ok(phone.includes('.ss .foot-signoff { margin-top: 28px; }'), 'phone signoff must be 28px, not 40px');
});

test('GT-355 (rank 5): hero vertical padding 48px / 48px desktop, phone top stays 20px', () => {
  const css = read('src/still-space.css');
  assert.ok(
    css.includes('.ss #hero { padding-top: 48px; padding-bottom: 48px; }'),
    'desktop hero must be 48px top / 48px bottom, not 64px / 72px',
  );
  const phone = afterMedia(css, '@media (max-width: 640px)');
  const phoneHero = phone.match(/\.ss #hero \{ padding-top: (\d+)px; padding-bottom: (\d+)px; \}/);
  assert.ok(phoneHero, 'the phone hero rule must carry both paddings');
  /* Floor: phone top never below 20px (GT-289 launcher clearance).
     The 740px-height CTA clearance depends on it. */
  assert.ok(Number(phoneHero[1]) >= 20, `phone hero top must be >= 20px, got ${phoneHero[1]}px`);
  assert.equal(phoneHero[1], '20', 'phone hero top must stay exactly 20px');
  assert.equal(phoneHero[2], '28', 'phone hero bottom must be 28px, not 40px');
});

test('GT-355 (hero details): eyebrow, H1, sub, note, gloss, desk card', () => {
  const css = read('src/still-space.css');
  assert.ok(css.includes('.ss .hero .eyebrow { margin-bottom: 14px; }'), 'hero eyebrow must be 14px desktop');
  assert.ok(
    css.includes('line-height: 1.04; font-weight: 600; margin-bottom: 16px;'),
    'H1 margin-bottom must be 16px, not 24px',
  );
  assert.ok(
    css.includes('.ss .hero-sub { font-size: 17px; max-width: 520px; margin-bottom: 16px;'),
    'hero sub margin-bottom must be 16px',
  );
  assert.ok(
    css.includes('.ss .hero-note { margin-top: 16px; font-size: 15px;'),
    'hero note margin-top must be 16px, not 20px',
  );
  assert.ok(
    css.includes('padding: 18px 16px 14px; margin-top: 12px; }'),
    'hero desk card must be 18px 16px 14px desktop, not 22px 22px 18px',
  );
  assert.ok(
    css.includes('color: var(--indigo); margin-bottom: 10px; display: flex;'),
    'desk label row must be 10px, not 14px',
  );
  const phone = afterMedia(css, '@media (max-width: 640px)');
  assert.ok(phone.includes('.ss .hero .eyebrow { margin-bottom: 12px; }'), 'phone eyebrow must be 12px');
  assert.ok(phone.includes('.ss .hero-sub { margin-bottom: 16px; }'), 'phone hero sub must be 16px, not 18px');
  assert.ok(phone.includes('.ss .hero-note { margin-top: 16px; }'), 'phone hero note must be 16px');
  assert.ok(phone.includes('.ss .hero-desk { padding: 16px 14px 12px; }'), 'phone desk card must be 16px 14px 12px');
  const gloss = afterMedia(css, '@media (max-width: 700px)');
  assert.ok(
    gloss.includes('.ss .hero-notes .hero-gloss { margin-top: 20px; }'),
    'phone hero gloss must be 20px, not 32px',
  );
  assert.ok(
    css.includes('.ss .hero-notes .hero-gloss { margin-top: 0; }'),
    'desktop hero gloss stays 0 (grid gap carries it)',
  );
});

test('GT-355 (rank 9): step top padding and grid gap', () => {
  const css = read('src/still-space.css');
  assert.ok(css.includes('.ss .step { padding-top: 8px; }'), 'step top padding must be 8px, not 20px (orphaned space)');
  assert.ok(
    css.includes('color: var(--seal); margin-bottom: 10px; }'),
    'step number margin-bottom must be 10px, not 12px',
  );
  const steps = css.match(/\.ss \.steps \{[^}]*\}/);
  assert.ok(steps && steps[0].includes('gap: 32px;'), 'steps grid gap must be 32px desktop, not 48px');
  const stacked = afterMedia(css, '@media (max-width: 820px)');
  assert.ok(
    stacked.includes('.ss .steps, .ss .cards, .ss .faq-list { grid-template-columns: 1fr; gap: 24px; }'),
    'stacked steps/cards/FAQ gap must be 24px',
  );
});

test('GT-355 (rank 8): preview main card, head, floats, counter, caption, CTA', () => {
  const css = read('src/still-space.css');
  assert.ok(
    css.includes('padding: 20px 32px 20px;'),
    'preview main card must be 20px 32px 20px desktop: top/bottom tighten from 28px/24px, but the 32px sides stay (GT-346 invariant: the floats overlap the card by 24px, so 24px sides would leave 0px clearance against the Replay button)',
  );
  const head = css.match(/\.ss \.workspace-preview-head \{[^}]*\}/);
  assert.ok(head, 'the preview head rule must exist');
  assert.ok(head[0].includes('padding-bottom: 10px;'), 'preview head padding-bottom must be 10px, not 16px');
  assert.ok(head[0].includes('margin-bottom: 12px;'), 'preview head margin-bottom must be 12px, not 20px');
  /* 10 + 12 = 22px total under the head, down from 36px. */
  const floats = css.match(/padding: 12px 14px;/g) ?? [];
  assert.equal(floats.length, 2, `both float cards must be 12px 14px, found ${floats.length}`);
  assert.ok(
    css.includes('.ss .workspace-preview-counter {\n    margin-top: 12px;'),
    'preview step counter must be 12px, not 20px',
  );
  assert.ok(css.includes('margin: 16px auto 0;'), 'preview caption must be 16px, not 24px');
  assert.ok(
    css.includes('.ss .workspace-preview-next {\n    margin-top: 20px;'),
    'preview next CTA must be 20px, not 32px',
  );
  const stacked = afterMedia(css, '@media (max-width: 820px)');
  assert.ok(stacked.includes('padding: 20px 16px 16px;'), 'phone preview card must be 20px 16px 16px');
});

test('GT-355 (rank 7 + 10): after-start strip, demo spacing, card internals', () => {
  const css = read('src/still-space.css');
  assert.ok(
    css.includes('.ss .after-start { margin-top: 32px; background: var(--sand); padding: 20px 24px; }'),
    'after-start strip must be 20px 24px desktop, not 28px 32px',
  );
  const phone = afterMedia(css, '@media (max-width: 640px)');
  assert.ok(phone.includes('.ss .after-start { padding: 16px 20px; }'), 'phone after-start must be 16px 20px');
  assert.ok(
    css.includes('.ss .demo-examples { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; }'),
    'demo examples margin-top must be 16px, not 28px',
  );
  assert.ok(
    css.includes('.ss .chat-composer { display: flex; gap: 10px; margin-top: 16px; }'),
    'composer margin-top must be 16px, not 28px',
  );
  assert.ok(css.includes('margin-top: 16px; font-size: 14px;'), 'chat caption margin-top must be 16px, not 28px');
  assert.ok(css.includes('.ss .lead-note { max-width: 680px; margin: 16px 0 0;'), 'lead note must be 16px, not 20px');
  assert.ok(css.includes('.ss .demo-cta { text-align: left; margin-top: 20px; }'), 'demo CTA must be 20px, not 32px');
  assert.ok(css.includes('line-height: 1.1; margin: 12px 0 4px; }'), 'price figure must be 12px 0 4px, not 16px 0 4px');
  assert.ok(
    css.includes('color: var(--indigo); margin-bottom: 12px; }'),
    'price kind margin-bottom must be 12px, not 20px',
  );
  assert.ok(css.includes('.ss .card p { margin-bottom: 16px; }'), 'card body paragraphs must be 16px, not 28px');
  assert.ok(css.includes('.ss .card .price-list { margin: 0 0 16px;'), 'price list margin-bottom must be 16px, not 28px');
  assert.ok(
    css.includes('.ss .pricing-signin-note { font-size: 15px; margin-top: 16px;'),
    'sign-in note must be 16px, not 24px',
  );
  assert.ok(
    css.includes('gap: 28px 32px; margin-top: var(--block-gap); max-width: 960px;'),
    'FAQ grid gap must be 28px 32px desktop, not 40px 48px',
  );
  assert.ok(
    css.includes('.ss .cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px;'),
    'pricing cards grid gap must be 24px, not 32px',
  );
});

test('GT-355 (audit correction): scroll-fill keeps margin 0 auto, no top margin added', () => {
  const css = read('src/still-space.css');
  const fill = css.match(/\.ss \.scroll-fill \{[^}]*\}/);
  assert.ok(fill, 'the .scroll-fill rule must exist');
  assert.ok(fill[0].includes('margin: 0 auto;'), 'scroll-fill must keep margin 0 auto');
  assert.ok(!fill[0].includes('var(--block-gap)'), 'scroll-fill must not gain a block-gap top margin');
});

test('GT-355 (widget): panel header and messages region tighten', () => {
  const tsx = read('src/components/ChatWidget.tsx');
  assert.ok(
    tsx.includes('border-b border-line px-4 py-3 '),
    'widget panel header must be px-4 py-3, not px-5 py-3.5',
  );
  assert.ok(
    tsx.includes('overscroll-contain px-3.5 py-3'),
    'widget messages region must be px-3.5 py-3, not px-4 py-4',
  );
  assert.ok(!tsx.includes('px-5 py-3.5'), 'the old widget header padding must be gone');
});

test('GT-355: 44px tap floors untouched', () => {
  const css = read('src/still-space.css');
  for (const floor of [
    '.ss .faq-item summary { cursor: pointer; list-style: none; min-height: 44px;',
    '.ss .foot-links a, .ss .foot-links button { display: flex; align-items: center; min-height: 44px;',
    '.ss .chat-composer input {',
    'min-height: 44px;',
  ]) {
    assert.ok(css.includes(floor), `tap floor must survive: ${floor.slice(0, 50)}`);
  }
  const widget = read('src/components/ChatWidget.tsx');
  assert.ok(widget.includes('min-h-[44px]'), 'widget send button keeps its 44px floor');
  assert.ok(css.includes('.ss .chat-composer .btn { min-height: 44px;'), 'composer button keeps its 44px floor');
  assert.ok(css.includes('padding: 8px 14px; min-height: 44px;'), 'demo chips keep their 44px floor');
});

test('GT-355: GT-354 header grid and What you get headings survive', () => {
  const css = read('src/still-space.css');
  assert.ok(
    css.includes('grid-template-columns: auto 1fr auto;'),
    'the GT-354 header grid must survive this pass',
  );
  const tsx = read('src/components/StillSpaceLanding.tsx');
  const labels = tsx.match(/<h4 className="price-list-label">\{t\.whatYouGet\}<\/h4>/g) ?? [];
  assert.equal(labels.length, 2, `expected 2 What you get labels, found ${labels.length}`);
});

test('GT-355: prices unchanged, no new policy wording, no em dashes', () => {
  /* Prices render through constants, not literals, so the pin
     reads the source of truth in businessFacts.ts (the literal
     P-strings in the landing file are comments only). */
  const facts = read('src/lib/businessFacts.ts');
  for (const constant of [
    'export const PILOT_PRICE_PHP = 5500;',
    'export const PILOT_DEPOSIT_PHP = 2750;',
    'export const PILOT_BALANCE_PHP = 2750;',
    'export const REGULAR_PRICE_PHP = 12000;',
  ]) {
    assert.ok(facts.includes(constant), `price constant must be unchanged: ${constant}`);
  }
  const tsx = read('src/components/StillSpaceLanding.tsx');
  assert.ok(
    tsx.includes('depositSum: `${formatPeso(PILOT_DEPOSIT_PHP)} + ${formatPeso(PILOT_BALANCE_PHP)} = ${formatPeso(PILOT_PRICE_PHP)}`'),
    'the deposit arithmetic line must be byte-identical',
  );
  assert.ok(!tsx.includes('Agent API included'), 'the undecided Agent API claim must stay off the page');
  for (const path of [
    'src/still-space.css',
    'src/components/ChatWidget.tsx',
    'src/components/StillSpaceLanding.tsx',
    'src/lib/gt355.test.ts',
    'index.html',
  ]) {
    /* The character itself is written as an escape so this file
       holds no literal em dash byte. */
    assert.ok(!read(path).includes('\u2014'), `${path} must not contain an em dash`);
  }
});

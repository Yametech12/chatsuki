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
  assert.ok(
    desk.includes('min-width: 0;'),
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
    css.includes('.ss .hero-sub { margin-bottom: 18px; }'),
    'the phone hero sub margin trim is missing',
  );
});

test('B5: header wordmark tap area is at least 44px wide', () => {
  const css = readRepoFile('src/still-space.css');
  assert.ok(
    css.includes('min-width: 44px;'),
    'the wordmark link has no 44px minimum width',
  );
});

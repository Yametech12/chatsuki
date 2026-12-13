import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/*
  GT-352: widget behavior pins, in the same file-content style as
  the GT-314 launcher guards (the suite is DOM-free, so the dialog,
  keyboard, and event wiring is pinned at the source level).

  Behavior being pinned: the panel is a real dialog (role,
  aria-modal, focus trap, focus move on open on every device);
  focus is restored when a focused control unmounts mid-flow; the
  panel lifts above the on-screen keyboard via visualViewport; the
  "See the demo" close event closes the sheet; the scrim signals
  the block at tablet widths; the Start a pilot chip sits up front
  and the suggestion chips can be brought back after the first send.
*/

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function readRepoFile(path: string): string {
  return readFileSync(join(repoRoot, path), 'utf8');
}

const widget = readRepoFile('src/components/ChatWidget.tsx');
const css = readRepoFile('src/index.css');

test('GT-352 (A-351-07): the panel is a dialog with a focus trap', () => {
  assert.ok(
    widget.includes('role="dialog"'),
    'the panel section must carry role="dialog"',
  );
  assert.ok(
    widget.includes('aria-modal="true"'),
    'the panel section must carry aria-modal="true"',
  );
  assert.ok(
    widget.includes('tabIndex={-1}'),
    'the panel section must be focusable so focus can move into the dialog on open',
  );
  assert.ok(
    widget.includes('onKeyDown={onPanelKeyDown}'),
    'the panel section must wire the Tab trap handler',
  );
  assert.ok(
    widget.includes('const onPanelKeyDown'),
    'the Tab trap handler must exist',
  );
  const trapStart = widget.indexOf('const onPanelKeyDown');
  const trapBody = widget.slice(trapStart, widget.indexOf('const sendText', trapStart));
  assert.ok(
    trapBody.includes("event.key !== 'Tab'"),
    'the trap must only handle Tab',
  );
  assert.ok(
    trapBody.includes('event.preventDefault()'),
    'the trap must wrap focus instead of letting Tab escape behind the scrim',
  );
  assert.ok(
    trapBody.includes('document.activeElement === panel'),
    'Shift+Tab from the panel container itself (touch-open focus) must wrap to the last control',
  );
});

test('GT-352 (fresh-eye follow-up): the widget composer uses the send enter key', () => {
  assert.ok(
    widget.includes('enterKeyHint="send"'),
    'the widget composer input must carry enterKeyHint="send" like the demo input',
  );
});

test('GT-352 (A-351-07): focus moves into the dialog on open on every device', () => {
  const openStart = widget.indexOf('document.addEventListener(\'keydown\', onKey);');
  assert.ok(openStart !== -1, 'the open effect is missing');
  const openBody = widget.slice(openStart, widget.indexOf('return () => document.removeEventListener', openStart));
  assert.ok(
    openBody.includes('panelRef.current?.focus({ preventScroll: true })'),
    'opening must focus the panel section itself, on every device, not only hover-capable ones',
  );
  assert.ok(
    openBody.includes("window.matchMedia('(hover: hover) and (pointer: fine)')"),
    'hover-capable devices must still land straight in the composer, ready to type',
  );
});

test('GT-352 (A-351-08): focus is restored to the composer when a focused control unmounts mid-flow', () => {
  assert.ok(
    widget.includes('[chipsDismissed, leadStep, orderStep, leadDone, open]'),
    'a focus-restore effect must run when the chips, lead step, order step, or lead-done state changes',
  );
  const restoreStart = widget.indexOf('document.activeElement !== document.body');
  assert.ok(restoreStart !== -1, 'the focus-restore effect must detect focus lost to body');
  const restoreBody = widget.slice(restoreStart, widget.indexOf('inputRef.current?.focus', restoreStart) + 60);
  assert.ok(
    restoreBody.includes('inputRef.current?.focus({ preventScroll: true })'),
    'lost focus must return to the composer input',
  );
});

test('GT-352 (A-351-02, A-351-11): the widget listens to visualViewport and lifts the panel above the keyboard', () => {
  assert.ok(
    widget.includes("window.visualViewport?.addEventListener('resize', recompute)"),
    'the widget must recompute on visualViewport resize, so toolbar flips recompute the anchor and keyboard opens are measured',
  );
  assert.ok(
    widget.includes('window.innerHeight - visual.height'),
    'keyboard height must come from the visualViewport shrink',
  );
  assert.ok(
    widget.includes('shrink > 150'),
    'the keyboard threshold must separate a keyboard open from a toolbar flip',
  );
  assert.ok(
    widget.includes('style.bottom = keyboardHeight + PANEL_EDGE_PX'),
    'a docked panel with the keyboard open must sit keyboard height plus the 12px gap above the bottom',
  );
  assert.ok(
    widget.includes('Math.max(\n        200,'),
    'a keyboard-shortened panel must keep a 200px floor so it stays usable',
  );
});

test('GT-352 (improvement 9): the widget closes on the chatsuki:close-chat window event', () => {
  assert.ok(
    widget.includes("window.addEventListener('chatsuki:close-chat', onCloseChat)"),
    'the widget must listen for the exact chatsuki:close-chat event the landing dispatches from "See the demo"',
  );
  const listenerStart = widget.indexOf('const onCloseChat = () => setOpen(false);');
  assert.ok(listenerStart !== -1, 'the close-chat handler must exist');
  const listenerBody = widget.slice(listenerStart, listenerStart + 400);
  assert.ok(
    listenerBody.includes("window.addEventListener('chatsuki:close-chat', onCloseChat)"),
    'the close-chat handler must be wired to the exact chatsuki:close-chat event',
  );
});

test('GT-352 (A-351-15): the scrim signals the block at tablet widths', () => {
  assert.ok(
    widget.includes('className="fixed inset-0 z-40 bg-brand-deep/50 cursor-default lg:hidden"'),
    'the scrim must run up to the lg breakpoint so the demo block is signaled at tablet widths',
  );
  assert.equal(
    widget.includes('cursor-default sm:hidden'),
    false,
    'the old phones-only scrim must be gone',
  );
});

test('GT-352 (improvement 3): a Start a pilot chip sits with the suggestions up front', () => {
  const chipsStart = widget.indexOf('const suggestionChips');
  assert.ok(chipsStart !== -1, 'suggestionChips is missing');
  const chipsBody = widget.slice(chipsStart, widget.indexOf('];', chipsStart));
  assert.ok(
    chipsBody.includes('copy.chipsStart'),
    'the suggestion chips must include the Start a pilot chip up front',
  );
  assert.ok(
    chipsBody.includes('beginLead()'),
    'the Start a pilot chip must start the lead flow directly',
  );
});

test('GT-352 (improvement 11): the suggestion chips can be brought back after the first send', () => {
  assert.ok(
    widget.includes('copy.chipsShowLabel'),
    'a restore control must offer the suggestions back after they dismiss',
  );
  assert.ok(
    widget.includes('onClick={() => setChipsDismissed(false)}'),
    'the restore control must clear the dismissed flag',
  );
});

test('GT-352 (S-351-01): the z-65 rescue covers the 501-704px band, not only max-height 500px', () => {
  assert.ok(
    css.includes('@media (max-height: 704px)'),
    'the z-65 rescue must extend to the 501-704px band where the anchored panel used to hide its close control',
  );
  const rescueStart = css.indexOf('@media (max-height: 704px)');
  const rescueBody = css.slice(rescueStart, rescueStart + 200);
  assert.ok(
    rescueBody.includes('z-index: 65;'),
    'the extended rescue must put the panel above the sticky header',
  );
});

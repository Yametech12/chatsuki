import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/*
  GT-314: launcher drag regression pins, in the same file-content
  style as the interactions and responsiveFixes guards (the suite
  is DOM-free, so the drag behavior is pinned at the wiring level).

  Live failure being pinned against: the cat <img> inside the
  launcher button is natively draggable, so the browser hijacked
  the GT-313 pointer drag into an HTML5 image drag after the first
  move (dragstart on the img, pointercancel on the button, capture
  lost, no further pointermove), and the cat never left its corner.
  The same cancel path also set the click suppression flag, so the
  first genuine click after a drag attempt did nothing. Verified
  in a local CDP reproduction of the production build.
*/

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

function readRepoFile(path: string): string {
  return readFileSync(join(repoRoot, path), 'utf8');
}

const widget = readRepoFile('src/components/ChatWidget.tsx');

test('GT-314: the mark images are not natively draggable', () => {
  const occurrences = widget.split('draggable={false}').length - 1;
  assert.ok(
    occurrences >= 2,
    'both AnimatedMark images (animated WebP and static PNG) must carry draggable={false} so the browser cannot hijack the launcher drag into a native image drag',
  );
});

test('GT-314: the launcher button swallows dragstart as a second guard', () => {
  assert.ok(
    widget.includes('onDragStart={(event) => event.preventDefault()}'),
    'the launcher button must preventDefault dragstart so no draggable descendant can start a native drag',
  );
});

test('GT-314: the launcher button is not text-selectable', () => {
  assert.ok(
    widget.includes('touch-none select-none'),
    'the launcher button must carry select-none alongside touch-none so a drag never selects page text',
  );
});

test('GT-314: click suppression is set only on pointerup after a real drag', () => {
  const upStart = widget.indexOf('const onLauncherPointerUp');
  const cancelStart = widget.indexOf('const onLauncherPointerCancel');
  assert.ok(upStart !== -1, 'onLauncherPointerUp handler is missing');
  assert.ok(cancelStart !== -1, 'onLauncherPointerCancel handler is missing');
  const upBody = widget.slice(upStart, cancelStart);
  assert.ok(
    upBody.includes('if (drag?.moved) launcherSuppressClickRef.current = true;'),
    'pointerup must set the suppression flag only when the drag actually moved',
  );
  const cancelBody = widget.slice(
    cancelStart,
    widget.indexOf('const onLauncherClick', cancelStart),
  );
  assert.ok(
    !cancelBody.includes('launcherSuppressClickRef'),
    'pointercancel must never touch the suppression flag: a cancelled gesture is not a finished drag, and the next genuine click must open the panel on the first try',
  );
});

test('GT-314: the launcher wires the split up and cancel handlers', () => {
  assert.ok(
    widget.includes('onPointerUp={onLauncherPointerUp}'),
    'the launcher button must wire onPointerUp to onLauncherPointerUp',
  );
  assert.ok(
    widget.includes('onPointerCancel={onLauncherPointerCancel}'),
    'the launcher button must wire onPointerCancel to onLauncherPointerCancel',
  );
  assert.ok(
    !widget.includes('onLauncherPointerEnd'),
    'the GT-313 combined pointer-end handler must stay retired',
  );
});

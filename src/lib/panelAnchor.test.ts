import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PANEL_EDGE_PX,
  PANEL_GAP_PX,
  computePanelAnchor,
  panelSizeForViewport,
} from './panelAnchor';

/*
  GT-315: panel anchoring regression pins. The geometry lives in a
  pure module, so it is unit tested directly; the ChatWidget wiring
  is pinned at the file-content level like the GT-314 guards (the
  suite is DOM-free).

  Behavior being pinned: after the cat launcher is dragged, the
  chat panel opens adjacent to the cat (above it in the lower
  half, below it in the upper half, aligned to the cat's side) and
  fully inside the viewport; a never-dragged launcher keeps the
  panel's default docked position.
*/

const LAUNCHER = 56;

function anchor(
  launcherX: number,
  launcherY: number,
  viewportWidth: number,
  viewportHeight: number,
) {
  const size = panelSizeForViewport(viewportWidth, viewportHeight);
  return computePanelAnchor({
    launcherX,
    launcherY,
    launcherSize: LAUNCHER,
    viewportWidth,
    viewportHeight,
    panelWidth: size.width,
    panelHeight: size.height,
  });
}

test('GT-315: panel size mirrors the panel classes per breakpoint', () => {
  assert.deepEqual(panelSizeForViewport(1280, 800), {
    width: 380,
    height: 560,
  });
  // Short desktop window: the 78dvh max-height binds.
  assert.deepEqual(panelSizeForViewport(1280, 600), {
    width: 380,
    height: 468,
  });
  // Phone: near-full width with 12px margins, min(600px, 82dvh).
  const phone = panelSizeForViewport(375, 667);
  assert.equal(phone.width, 351);
  assert.ok(
    Math.abs(phone.height - 546.94) < 0.001,
    `phone panel height ${phone.height} should be 82% of 667`,
  );
});

test('GT-315: cat in the lower right opens the panel above it, right aligned', () => {
  // Desktop 1280x800, cat dragged near its home corner.
  const pos = anchor(1204, 724, 1280, 800);
  assert.equal(pos.left, 1204 + LAUNCHER - 380);
  assert.equal(pos.top, 724 - PANEL_GAP_PX - 560);
});

test('GT-315: cat in the upper left opens the panel below it, left aligned', () => {
  const pos = anchor(40, 30, 1280, 800);
  assert.equal(pos.left, 40);
  assert.equal(pos.top, 30 + LAUNCHER + PANEL_GAP_PX);
});

test('GT-315: cat in the upper right opens the panel below it, right aligned', () => {
  const pos = anchor(1100, 20, 1280, 800);
  assert.equal(pos.left, 1100 + LAUNCHER - 380);
  assert.equal(pos.top, 20 + LAUNCHER + PANEL_GAP_PX);
});

test('GT-315: the panel is clamped fully inside the viewport at the corners', () => {
  const size = panelSizeForViewport(1280, 800);
  for (const [x, y] of [
    [8, 8],
    [1216, 8],
    [8, 736],
    [1216, 736],
  ]) {
    const pos = anchor(x, y, 1280, 800);
    assert.ok(pos.left >= PANEL_EDGE_PX, `left ${pos.left} at cat ${x},${y}`);
    assert.ok(pos.top >= PANEL_EDGE_PX, `top ${pos.top} at cat ${x},${y}`);
    assert.ok(
      pos.left + size.width <= 1280 - PANEL_EDGE_PX,
      `right edge at cat ${x},${y}`,
    );
    assert.ok(
      pos.top + size.height <= 800 - PANEL_EDGE_PX,
      `bottom edge at cat ${x},${y}`,
    );
  }
});

test('GT-315: on a phone the panel keeps its margins and follows the cat vertically', () => {
  const size = panelSizeForViewport(375, 667);
  // Cat dragged to the top of a phone screen: panel below it.
  const topCat = anchor(160, 8, 375, 667);
  assert.equal(topCat.left, PANEL_EDGE_PX);
  assert.equal(topCat.top, 8 + LAUNCHER + PANEL_GAP_PX);
  assert.ok(topCat.top + size.height <= 667 - PANEL_EDGE_PX + 1);
  // Cat dragged to the bottom: panel above it, still fully inside.
  const bottomCat = anchor(160, 603, 375, 667);
  assert.equal(bottomCat.left, PANEL_EDGE_PX);
  assert.ok(bottomCat.top >= PANEL_EDGE_PX);
  assert.ok(bottomCat.top + size.height <= 667);
});

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const widget = readFileSync(
  join(repoRoot, 'src/components/ChatWidget.tsx'),
  'utf8',
);

test('GT-315: the widget anchors the panel only after a drag', () => {
  assert.ok(
    widget.includes("from '../lib/panelAnchor'"),
    'ChatWidget must import the panel anchor helpers',
  );
  assert.ok(
    widget.includes('open && launcherPos'),
    'the anchor must be gated on the panel being open and the launcher having been dragged, so the default docked position is untouched',
  );
  assert.ok(
    widget.includes('left: panelAnchor.left, top: panelAnchor.top'),
    'the panel section must take its left and top from the computed anchor',
  );
  assert.ok(
    widget.includes('panelSizeForViewport('),
    'the panel size used for anchoring must come from panelSizeForViewport so it stays in step with the panel classes',
  );
});

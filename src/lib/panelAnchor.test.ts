import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PANEL_EDGE_PX,
  PANEL_GAP_PX,
  PANEL_LEFT_ZONE_RIGHT_PX,
  computePanelAnchor,
  headerHeightForViewport,
  panelSizeForViewport,
  panelTopMinForViewport,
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
  // GT-352 (NA4): phone converges with desktop: height min(560px,
  // 78dvh), width viewport minus 12px margins (351 at 375px).
  const phone = panelSizeForViewport(375, 667);
  assert.equal(phone.width, 351);
  assert.ok(
    Math.abs(phone.height - 520.26) < 0.001,
    `phone panel height ${phone.height} should be 78% of 667`,
  );
  assert.deepEqual(panelSizeForViewport(390, 844), {
    width: 366,
    height: 560,
  });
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

test('GT-315 + GT-329: on a phone the panel keeps its margins and stays fully inside', () => {
  const size = panelSizeForViewport(375, 667);
  // Cat dragged to the top of a phone screen: the 78dvh sheet is
  // taller than the space under the cat, so the panel clamps to the
  // header-clear minimum top (77px) instead of the old 41px, which
  // put the header X behind the sticky header.
  const topCat = anchor(160, 8, 375, 667);
  assert.equal(topCat.left, PANEL_EDGE_PX);
  assert.equal(topCat.top, 77);
  assert.ok(topCat.top + size.height <= 667 - PANEL_EDGE_PX + 1);
  // Cat dragged to the bottom: panel above it, still fully inside,
  // top never under the header.
  const bottomCat = anchor(160, 603, 375, 667);
  assert.equal(bottomCat.left, PANEL_EDGE_PX);
  assert.ok(bottomCat.top >= 77);
  assert.ok(bottomCat.top + size.height <= 667);
});

test('GT-352 (S-351-01): the anchored panel top never slides under the sticky header, so the dead band is gone', () => {
  // The Sim2000 dead band: launcherY 394-651 at 390x844, 372-651
  // at 360x800, 332-651 at 360x719. Sweep every launcherY in those
  // bands: the panel top must stay at or below the header (top 77
  // minimum at 360/390px), so the avatar (top + 14) and the header
  // X (top + 14 to top + 58) are always fully below the 65px header
  // and a visible close control always exists.
  assert.equal(panelTopMinForViewport(360), 77);
  assert.equal(panelTopMinForViewport(390), 77);
  assert.equal(headerHeightForViewport(360), 65);
  for (const [vw, vh, lo, hi] of [
    [390, 844, 394, 651],
    [360, 800, 372, 651],
    [360, 719, 332, 651],
  ] as const) {
    for (let y = lo; y <= hi; y += 13) {
      const pos = anchor(160, y, vw, vh);
      assert.ok(pos.top >= 77, `top ${pos.top} at launcherY ${y} (${vw}x${vh})`);
      assert.ok(pos.top + 14 >= 65, `avatar top hidden at launcherY ${y}`);
      assert.ok(pos.top + 58 <= vh, `header X off screen at launcherY ${y}`);
    }
  }
  // The two-row nav band (641-1080px) clears its taller header.
  assert.equal(headerHeightForViewport(768), 134);
  assert.equal(panelTopMinForViewport(768), 146);
  for (let y = 8; y <= 900; y += 50) {
    const pos = anchor(300, y, 768, 1024);
    assert.ok(pos.top >= 146, `top ${pos.top} at launcherY ${y} (768x1024)`);
  }
});

test('GT-352 (A-351-15, A-351-16): below 1280px the panel stays in the left zone, clear of the right-edge controls', () => {
  // A dragged launcher on the right must not park the panel over
  // the demo Send button (768px) or the preview Replay button and
  // float-2 (1100px). The panel right edge stays at or left of 420.
  for (const [vw, vh] of [
    [768, 1024],
    [1024, 800],
    [1100, 800],
  ] as const) {
    const size = panelSizeForViewport(vw, vh);
    const pos = anchor(vw - 64, vh - 64, vw, vh);
    assert.ok(
      pos.left + size.width <= PANEL_LEFT_ZONE_RIGHT_PX,
      `panel right edge ${pos.left + size.width} at ${vw}x${vh}`,
    );
  }
  // At 1280px and up the panel returns to the right, aligned to a
  // right-side launcher.
  const wide = anchor(1204, 724, 1280, 800);
  assert.ok(wide.left + 380 > PANEL_LEFT_ZONE_RIGHT_PX);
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
    widget.includes('style.left = panelAnchor.left'),
    'the panel style must take its left from the computed anchor',
  );
  assert.ok(
    widget.includes('style.top = panelAnchor.top'),
    'the panel style must take its top from the computed anchor',
  );
  assert.ok(
    widget.includes('panelSizeForViewport('),
    'the panel size used for anchoring must come from panelSizeForViewport so it stays in step with the panel classes',
  );
});

test('GT-329: the phone chat panel is a floating sheet with a 12px bottom gap, and the launcher clears the phone safe area', () => {
  assert.ok(
    widget.includes('inset-x-0 bottom-3 flex h-[min(560px,78dvh)]'),
    'the docked phone panel must float 12px off the bottom edge at height min(560px, 78dvh), the desktop panel numbers (GT-352 NA4)',
  );
  assert.ok(
    widget.includes('max-sm:pb-[env(safe-area-inset-bottom)]'),
    'the phone panel must lift its composer above the phone safe area',
  );
  assert.ok(
    widget.includes('bottom-[max(2rem,calc(env(safe-area-inset-bottom)+1.25rem))]'),
    'the docked launcher must sit 32px off the bottom on phones (GT-352 NA4 / improvement 20) instead of 20px',
  );
  assert.ok(
    widget.includes('style.right = PANEL_EDGE_PX'),
    'an anchored phone panel must keep its 12px right margin so the anchor width model holds',
  );
});

test('GT-352 (A-351-15, A-351-16): the docked panel sits left below xl, clear of the right-edge controls', () => {
  assert.ok(
    widget.includes('sm:left-5 sm:right-auto'),
    'below xl the docked panel must sit on the left, so it cannot cover the demo Send button or the preview Replay button and float-2',
  );
  assert.ok(
    widget.includes('xl:left-auto xl:right-5'),
    'at xl and up the docked panel returns to the right, where the capped rail leaves it clear of the stage',
  );
});

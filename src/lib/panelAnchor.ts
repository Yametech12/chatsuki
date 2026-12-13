/*
  GT-315: panel anchoring for the draggable chat launcher (GT-313 /
  GT-314). When the visitor has dragged the cat launcher away from
  its default bottom-right corner, the chat panel opens next to the
  cat instead of docking bottom-right. Pure functions of their
  inputs so the geometry is unit tested without a DOM; ChatWidget
  owns the rendering and passes the launcher's session position and
  the live viewport size.

  GT-352 (NA4): the phone panel converges with the desktop panel.
  Below the sm breakpoint (640px) the docked panel is a bottom
  sheet with a 12px bottom gap and height min(560px, 78dvh), the
  desktop panel's exact numbers, so phone and desktop converge.
  When it is anchored after a drag it keeps 12px margins, so the
  anchored model below that breakpoint is viewport width minus
  2 * PANEL_EDGE_PX. At sm and up the panel is 380px wide with
  height min(560px, 78dvh). Keep these numbers in step with the
  panel classes in ChatWidget.

  GT-352 (S-351-01): the anchored panel top can never slide under
  the sticky header. The old clamp put the top at 12px, so the top
  52px of the panel (avatar, title, header X) hid behind the
  opaque z-60 header and the panel had zero visible close controls
  in the dead band (launcherY 394-651 at 390x844). The top now
  clamps to at least the header height plus the edge (77px on
  phones, 146px where the nav is two rows), so the header X row
  is always below the header and tappable. The dead band is gone:
  every anchored top clears the header at every phone height.

  GT-352 (A-351-15, A-351-16): below 1280px the panel stays in a
  left zone (right edge at most PANEL_LEFT_ZONE_RIGHT_PX), so it
  cannot cover the right-edge controls it used to sit on: the demo
  composer's Send button at tablet widths (frame right edge
  ~711px at 768px) and the preview Replay button plus float-2 at
  desktop-narrow widths (Replay ends ~800px at 1100px). At 1280px
  and up the panel returns to the right, where the capped 1120px
  rail leaves it clear of the stage.
*/

export const PANEL_GAP_PX = 12;
export const PANEL_EDGE_PX = 12;
export const PANEL_SM_BREAKPOINT_PX = 640;

/* Sticky header heights by band (see the Sim2000 report): a single
   65px row on phones and on desktop, two rows of about 134px for
   every width 641-1080. The anchored panel top must clear them. */
export const HEADER_HEIGHT_PHONE_PX = 65;
export const HEADER_HEIGHT_TABLET_PX = 134;
export const HEADER_HEIGHT_DESKTOP_PX = 65;

/* Right edge of the left zone the panel is confined to below
   1280px (A-351-15, A-351-16). */
export const PANEL_LEFT_ZONE_RIGHT_PX = 420;
export const PANEL_LEFT_ZONE_MAX_WIDTH_PX = 1280;

export function headerHeightForViewport(viewportWidth: number): number {
  if (viewportWidth >= 641 && viewportWidth < 1081) {
    return HEADER_HEIGHT_TABLET_PX;
  }
  return HEADER_HEIGHT_PHONE_PX;
}

/* Lowest anchored panel top: header height plus the edge, so the
   header X row (top + 14px to top + 58px) is always fully below
   the sticky header. 77px on phones, 146px in the two-row band. */
export function panelTopMinForViewport(viewportWidth: number): number {
  return headerHeightForViewport(viewportWidth) + PANEL_EDGE_PX;
}

export interface PanelSize {
  width: number;
  height: number;
}

export function panelSizeForViewport(
  viewportWidth: number,
  viewportHeight: number,
): PanelSize {
  if (viewportWidth >= PANEL_SM_BREAKPOINT_PX) {
    return { width: 380, height: Math.min(560, 0.78 * viewportHeight) };
  }
  return {
    width: Math.max(0, viewportWidth - 2 * PANEL_EDGE_PX),
    height: Math.min(560, 0.78 * viewportHeight),
  };
}

export interface PanelAnchorInput {
  launcherX: number;
  launcherY: number;
  launcherSize: number;
  viewportWidth: number;
  viewportHeight: number;
  panelWidth: number;
  panelHeight: number;
  gap?: number;
  edge?: number;
}

export interface PanelAnchor {
  left: number;
  top: number;
}

/*
  Anchor rules: the panel sits on the launcher's side of the
  screen. Horizontally its edge aligns with the launcher's edge on
  whichever half the launcher's center is in (left edges align in
  the left half, right edges in the right half). Vertically it
  opens above the launcher when the launcher's center is in the
  lower half, below it in the upper half, with a fixed gap. The
  result is then clamped so the whole panel stays inside the
  viewport with at least `edge` px to spare on every side, the top
  never goes above the header-clear minimum, and below 1280px the
  panel stays in the left zone clear of the right-edge controls.
*/
export function computePanelAnchor(input: PanelAnchorInput): PanelAnchor {
  const gap = input.gap ?? PANEL_GAP_PX;
  const edge = input.edge ?? PANEL_EDGE_PX;
  const launcherCenterX = input.launcherX + input.launcherSize / 2;
  const launcherCenterY = input.launcherY + input.launcherSize / 2;

  const alignedLeft =
    launcherCenterX >= input.viewportWidth / 2
      ? input.launcherX + input.launcherSize - input.panelWidth
      : input.launcherX;
  const alignedTop =
    launcherCenterY >= input.viewportHeight / 2
      ? input.launcherY - gap - input.panelHeight
      : input.launcherY + input.launcherSize + gap;

  const minTop = panelTopMinForViewport(input.viewportWidth);
  const maxLeft = Math.max(
    edge,
    input.viewportWidth - input.panelWidth - edge,
  );
  const maxTop = Math.max(
    minTop,
    input.viewportHeight - input.panelHeight - edge,
  );

  let left = Math.round(Math.min(Math.max(edge, alignedLeft), maxLeft));
  const top = Math.round(Math.min(Math.max(minTop, alignedTop), maxTop));

  // GT-352 (A-351-15, A-351-16): below 1280px the panel stays in
  // the left zone, so a dragged launcher on the right cannot park
  // the panel over the demo Send button or the preview controls.
  if (
    input.viewportWidth >= PANEL_SM_BREAKPOINT_PX &&
    input.viewportWidth < PANEL_LEFT_ZONE_MAX_WIDTH_PX
  ) {
    const zoneMaxLeft = Math.max(
      edge,
      PANEL_LEFT_ZONE_RIGHT_PX - input.panelWidth,
    );
    left = Math.min(left, zoneMaxLeft);
  }

  return { left, top };
}

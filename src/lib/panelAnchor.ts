/*
  GT-315: panel anchoring for the draggable chat launcher (GT-313 /
  GT-314). When the visitor has dragged the cat launcher away from
  its default bottom-right corner, the chat panel opens next to the
  cat instead of docking bottom-right. Pure functions of their
  inputs so the geometry is unit tested without a DOM; ChatWidget
  owns the rendering and passes the launcher's session position and
  the live viewport size.

  The panel dimensions mirror the panel's own classes in
  ChatWidget: below the sm breakpoint (640px) the docked panel is
  a full-bleed bottom sheet (inset-x-0) with height
  min(640px, 92dvh); when it is anchored after a drag it keeps
  12px margins, so the anchored model below that breakpoint is
  viewport width minus 2 * PANEL_EDGE_PX. At sm and up the panel
  is 380px wide with height min(560px, 78dvh). Keep these numbers
  in step with those classes.
*/

export const PANEL_GAP_PX = 12;
export const PANEL_EDGE_PX = 12;
export const PANEL_SM_BREAKPOINT_PX = 640;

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
    height: Math.min(640, 0.92 * viewportHeight),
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
  viewport with at least `edge` px to spare on every side.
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

  const maxLeft = Math.max(
    edge,
    input.viewportWidth - input.panelWidth - edge,
  );
  const maxTop = Math.max(
    edge,
    input.viewportHeight - input.panelHeight - edge,
  );

  return {
    left: Math.round(Math.min(Math.max(edge, alignedLeft), maxLeft)),
    top: Math.round(Math.min(Math.max(edge, alignedTop), maxTop)),
  };
}

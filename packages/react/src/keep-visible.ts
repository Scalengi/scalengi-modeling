/**
 * Geometry that keeps a selected element visible when the properties panel
 * opens over, or beside, the canvas. Screen pixels throughout; no DOM access.
 */
export type ScreenRect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/**
 * The part of `canvas` not covered by `obstacles` (such as a properties panel).
 * Each obstacle trims the side it covers, keeping the larger remaining area.
 */
export function visibleCanvasArea(
  canvas: ScreenRect,
  obstacles: readonly ScreenRect[],
): ScreenRect {
  let area = { ...canvas };
  for (const box of obstacles) {
    if (
      box.right <= area.left ||
      box.left >= area.right ||
      box.bottom <= area.top ||
      box.top >= area.bottom
    )
      continue;
    const options: ScreenRect[] = [
      { ...area, right: Math.max(area.left, box.left) },
      { ...area, left: Math.min(area.right, box.right) },
      { ...area, bottom: Math.max(area.top, box.top) },
      { ...area, top: Math.min(area.bottom, box.bottom) },
    ];
    const size = (r: ScreenRect) => (r.right - r.left) * (r.bottom - r.top);
    area = options.reduce((best, next) =>
      size(next) > size(best) ? next : best,
    );
  }
  return area;
}

/**
 * Whether `box` (a panel) covers any part of `target` or the `margin` around
 * it, where the quick-add buttons sit.
 */
export function coveredBy(
  target: ScreenRect,
  box: ScreenRect,
  margin: number,
): boolean {
  return (
    box.left < target.right + margin &&
    box.right > target.left - margin &&
    box.top < target.bottom + margin &&
    box.bottom > target.top - margin
  );
}

/**
 * Everything a panel hides, on its side of the canvas: the panel itself and
 * what lies beyond it. A panel placed beside the canvas shrinks it, so a shape
 * pushed past that edge is hidden by the panel too.
 */
export function panelShadow(canvas: ScreenRect, panel: ScreenRect): ScreenRect {
  const far = 1e9;
  const middleX = (canvas.left + canvas.right) / 2;
  const middleY = (canvas.top + canvas.bottom) / 2;
  if (panel.left >= middleX)
    return { left: panel.left, right: far, top: -far, bottom: far };
  if (panel.right <= middleX)
    return { left: -far, right: panel.right, top: -far, bottom: far };
  if (panel.top >= middleY)
    return { left: -far, right: far, top: panel.top, bottom: far };
  return { left: -far, right: far, top: -far, bottom: panel.bottom };
}

function axisOffset(
  start: number,
  end: number,
  visibleStart: number,
  visibleEnd: number,
  margin: number,
): number {
  const span = end - start;
  const room = visibleEnd - visibleStart;
  if (span + 2 * margin <= room) {
    if (start - margin < visibleStart) return visibleStart - (start - margin);
    if (end + margin > visibleEnd) return visibleEnd - (end + margin);
    return 0;
  }
  // Larger than the visible area: show as much of it as possible, moving the
  // least. Nothing moves when it already spans the whole visible area.
  const inner = Math.max(0, Math.min(margin, (room - 1) / 2));
  if (start >= visibleStart + inner) return visibleStart + inner - start; // its start is shown, its end is cut
  if (end <= visibleEnd - inner) return visibleEnd - inner - end; // the reverse
  return 0;
}

/**
 * The smallest pan, in screen pixels, that brings `target` and a `margin`
 * around it inside `visible`. `{ x: 0, y: 0 }` when it is already visible.
 * The zoom never changes: add the result to the viewport translation.
 */
export function revealOffset(
  target: ScreenRect,
  visible: ScreenRect,
  margin: number,
): { x: number; y: number } {
  if (visible.right <= visible.left || visible.bottom <= visible.top)
    return { x: 0, y: 0 };
  const x = axisOffset(
    target.left,
    target.right,
    visible.left,
    visible.right,
    margin,
  );
  const y = axisOffset(
    target.top,
    target.bottom,
    visible.top,
    visible.bottom,
    margin,
  );
  // Sub-pixel corrections are noise, not a reason to move the canvas.
  return {
    x: Math.abs(x) < 1 ? 0 : Math.round(x) || 0,
    y: Math.abs(y) < 1 ? 0 : Math.round(y) || 0,
  };
}

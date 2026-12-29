/** Viewport rect of the control a surface animates from/to. */
export interface MotionRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * CSS `transform-origin` that puts the origin control's centre at the
 * pivot of the target surface, so a panel/dialog grows out of the dock
 * icon, tab or button that opened it (UX §9 spatial continuity) and
 * shrinks back into it on close. Percentages may leave 0–100 (a dock
 * icon below the panel pivots below it); clamped to a sane band so a
 * far-away origin can never fling the surface across the screen.
 */
export function originTransformOrigin(origin: MotionRect, target: MotionRect): string {
  const clamp = (value: number) => Math.min(150, Math.max(-50, value));
  const x =
    target.width > 0 ? clamp(((origin.x + origin.width / 2 - target.x) / target.width) * 100) : 50;
  const y =
    target.height > 0
      ? clamp(((origin.y + origin.height / 2 - target.y) / target.height) * 100)
      : 50;
  return `${x.toFixed(2)}% ${y.toFixed(2)}%`;
}

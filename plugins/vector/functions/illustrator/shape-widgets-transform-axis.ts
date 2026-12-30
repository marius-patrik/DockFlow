/** One axis of a transform-widget drag: scale + new origin. */
export function transformAxis(
  handleSide: boolean,
  negativeSide: boolean,
  anchor: number,
  startHandle: number,
  point: number,
  size: number,
  origin: number,
  centreOrigin: number,
  fromCentre: boolean,
): { scale: number; origin: number; size: number } {
  const scale = handleSide ? (point - anchor) / (startHandle - anchor || 1) : 1;
  const nextSize = Math.max(0.01, size * Math.abs(scale));
  if (fromCentre) return { scale, origin: centreOrigin - nextSize / 2, size: nextSize };
  if (!handleSide) return { scale, origin, size: nextSize };
  // Anchor edge stays put; flipping past it mirrors the box across it.
  const flipped = scale < 0;
  const nextOrigin = negativeSide !== flipped ? anchor - nextSize : anchor;
  return { scale, origin: nextOrigin, size: nextSize };
}

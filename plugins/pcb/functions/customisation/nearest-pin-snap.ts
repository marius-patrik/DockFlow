/**
 * Pin snap (settings-dead-b): nearest pin connection point within
 * `toleranceMm` of `point`, else null. Wired in KicadPanel.toSheet
 * behind `snapToPins` so wire/placement endpoints land exactly on
 * pins instead of only on the grid.
 */
export function nearestPinSnap(
  point: { x: number; y: number },
  pins: ReadonlyArray<{ x: number; y: number }>,
  toleranceMm: number,
): { x: number; y: number } | null {
  if (!(toleranceMm > 0)) return null;
  let best: { x: number; y: number } | null = null;
  let bestDistance = toleranceMm;
  for (const pin of pins) {
    const distance = Math.hypot(pin.x - point.x, pin.y - point.y);
    if (distance <= bestDistance) {
      best = pin;
      bestDistance = distance;
    }
  }
  return best ? { x: best.x, y: best.y } : null;
}

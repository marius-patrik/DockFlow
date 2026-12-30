import type { CadPreferences } from '../cad-types';

/**
 * Sketch draft-point snapping from preferences (settings-dead-b):
 * `sketchSnapping` off = raw point; on = grid snap to
 * `snapIncrementMm` (stock 1 mm = the old Math.round), plus angle
 * snap relative to the previous point when the segment direction is
 * within 2° of an `angleSnapDeg` multiple (stock behaviour preserved:
 * freehand points far from a snap angle are untouched).
 */
export function snapSketchPoint(
  prefs: CadPreferences,
  point: [number, number],
  previous?: [number, number] | undefined,
): [number, number] {
  if (!prefs.sketchSnapping) return point;
  let [x, y] = point;
  const step = prefs.angleSnapDeg;
  if (previous && step > 0) {
    const dx = x - previous[0];
    const dy = y - previous[1];
    const length = Math.hypot(dx, dy);
    if (length > 0) {
      const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
      const snapped = Math.round(angle / step) * step;
      if (Math.abs(snapped - angle) <= Math.min(2, step / 2)) {
        const radians = (snapped * Math.PI) / 180;
        x = previous[0] + length * Math.cos(radians);
        y = previous[1] + length * Math.sin(radians);
      }
    }
  }
  const increment = prefs.snapIncrementMm > 0 ? prefs.snapIncrementMm : 1;
  const snap = (value: number) => Math.round(value / increment) * increment;
  return [snap(x), snap(y)];
}

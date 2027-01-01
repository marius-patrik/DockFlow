import { pointSegmentDistance } from './point-segment-distance';
import type { SlideShape } from './slide-model';

/** Distance from a point to the nearest stroke segment, inches. */
export function inkHitDistance(shape: SlideShape, x: number, y: number): number {
  const probe = { x, y, pressure: 0.5, tiltX: 0, tiltY: 0, t: 0 };
  const pts = shape.inkPoints;
  if (pts.length === 1) return Math.hypot(x - (pts[0]?.x ?? 0), y - (pts[0]?.y ?? 0));
  let best = Number.POSITIVE_INFINITY;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (a && b) best = Math.min(best, pointSegmentDistance(probe, a, b));
  }
  return best;
}

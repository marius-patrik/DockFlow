import type { Vec3 } from './scene-types';
import type { SculptDab } from './sculpt';
import { distance } from './sculpt-stroke-distance';
import { lerpVec } from './sculpt-stroke-lerp-vec';

/** Lazy mouse: the brush anchor lags behind the cursor by
 * lazyRadius, smoothing hand jitter out of the stroke path. */
export function lazyMousePoints(points: SculptDab[], lazyRadius: number): SculptDab[] {
  if (lazyRadius <= 0 || points.length === 0) return points;
  const out: SculptDab[] = [points[0] as SculptDab];
  let anchor = (points[0] as SculptDab).co;
  for (let i = 1; i < points.length; i++) {
    const point = points[i] as SculptDab;
    const gap = distance(point.co, anchor);
    if (gap > lazyRadius) {
      anchor = lerpVec(point.co, anchor, lazyRadius / gap);
    }
    out.push({ ...point, co: [...anchor] as Vec3 });
  }
  return out;
}

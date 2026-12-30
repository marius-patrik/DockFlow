import { flattenSubpath, type Subpath, type Vec } from '../model';
import { dist } from './dist';
import type { SegmentHit } from './drawing-types';

/** Nearest point on any segment (sampled cubic, then refined). */
export function nearestSegment(
  subpaths: Subpath[],
  point: Vec,
  tolerance = Number.POSITIVE_INFINITY,
): SegmentHit | null {
  let best: SegmentHit | null = null;
  subpaths.forEach((sp, subpathIndex) => {
    const n = sp.anchors.length;
    const segments = sp.closed ? n : n - 1;
    for (let s = 0; s < segments; s++) {
      const a = sp.anchors[s];
      const b = sp.anchors[(s + 1) % n];
      if (a === undefined || b === undefined) continue;
      const flat = flattenSubpath({ closed: false, anchors: [a, b] }, 32);
      flat.forEach((p, i) => {
        const d = dist(point, p);
        if (d <= tolerance && (!best || d < best.distance))
          best = {
            subpathIndex,
            segmentIndex: s,
            t: flat.length > 1 ? i / (flat.length - 1) : 0,
            point: p,
            distance: d,
          };
      });
    }
  });
  return best;
}

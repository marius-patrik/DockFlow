import type { Subpath, Vec } from '../model';
import { dist } from './dist';
import type { AnchorHit } from './drawing-types';

export function nearestAnchor(
  subpaths: Subpath[],
  point: Vec,
  tolerance = Number.POSITIVE_INFINITY,
): AnchorHit | null {
  let best: AnchorHit | null = null;
  subpaths.forEach((sp, subpathIndex) => {
    sp.anchors.forEach((anchor, anchorIndex) => {
      const d = dist(point, anchor.point);
      if (d <= tolerance && (!best || d < best.distance))
        best = { subpathIndex, anchorIndex, point: anchor.point, distance: d };
    });
  });
  return best;
}

import { nodeSubpaths, type Vec, type VectorNode } from '../model';
import { sampleSubpath } from './sample-subpath';

/** Distance from a point to the path at position t (width drag). */
export function distanceAtPosition(node: VectorNode, point: Vec, position: number): number {
  let best = Infinity;
  for (const sp of nodeSubpaths(node)) {
    for (const sample of sampleSubpath(sp, 2)) {
      if (Math.abs(sample.t - position) < 0.02) {
        best = Math.min(best, Math.hypot(sample.point.x - point.x, sample.point.y - point.y));
      }
    }
  }
  return best;
}

import { nodeSubpaths, type Vec, type VectorNode } from '../model';
import { sampleSubpath } from './sample-subpath';

/** Nearest point on a node's subpaths: position t + distance (Width tool). */
export function nearestPathPosition(
  node: VectorNode,
  point: Vec,
): { t: number; distance: number } | null {
  let best: { t: number; distance: number } | null = null;
  for (const sp of nodeSubpaths(node)) {
    for (const sample of sampleSubpath(sp, 2)) {
      const distance = Math.hypot(sample.point.x - point.x, sample.point.y - point.y);
      if (!best || distance < best.distance) best = { t: sample.t, distance };
    }
  }
  return best;
}

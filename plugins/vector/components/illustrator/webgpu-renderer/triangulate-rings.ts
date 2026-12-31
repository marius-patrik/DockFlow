import type { Vec } from '../../../functions/illustrator/model';
import { earClip } from './ear-clip';
import { at } from './part-01-at';
import { numAt } from './part-01-num-at';
import { vecAt } from './part-01-vec-at';
import { pointInRing } from './point-in-ring';
import { segmentsCross } from './segments-cross';
import { signedArea } from './signed-area';

/**
 * Triangulate a compound path's closed rings honouring the fill rule:
 * rings nested at odd depth are holes (even-odd), or opposite-winding
 * nested rings are holes (nonzero). Holes bridge into their outer ring.
 */
export function triangulateRings(rings: Vec[][], fillRule: 'nonzero' | 'evenodd'): Vec[] {
  const valid = rings.filter((r) => r.length >= 3);
  if (valid.length <= 1) return valid.flatMap((r) => earClip(r));
  const depth = valid.map(
    (ring, i) => valid.filter((other, j) => j !== i && pointInRing(vecAt(ring, 0), other)).length,
  );
  const isHole = valid.map((ring, i) => {
    if (numAt(depth, i) === 0) return false;
    if (fillRule === 'evenodd') return numAt(depth, i) % 2 === 1;
    // Nonzero: hole when its winding opposes the innermost containing ring.
    const ringFirst = ring[0];
    if (!ringFirst) return false;
    let parent = -1;
    valid.forEach((other, j) => {
      if (
        j !== i &&
        pointInRing(vecAt(ring, 0), other) &&
        (parent < 0 || numAt(depth, j) > numAt(depth, parent))
      ) {
        parent = j;
      }
    });
    return (
      parent >= 0 && Math.sign(signedArea(ring)) !== Math.sign(signedArea(at(valid, parent, [])))
    );
  });
  const triangles: Vec[] = [];
  valid.forEach((ring, i) => {
    if (at(isHole, i, false)) return;
    // Direct holes: contained by this ring, one depth deeper, no other
    // filled ring between.
    const holes = valid.filter(
      (other, j) =>
        at(isHole, j, false) &&
        numAt(depth, j) === numAt(depth, i) + 1 &&
        pointInRing(vecAt(other, 0), ring),
    );
    let merged = signedArea(ring) < 0 ? [...ring].reverse() : [...ring];
    for (const hole of holes) {
      const oriented = signedArea(hole) > 0 ? [...hole].reverse() : [...hole];
      const start = oriented.reduce((best, p, k) => (p.x > vecAt(oriented, best).x ? k : best), 0);
      const holePt = vecAt(oriented, start);
      // Nearest visible merged vertex (bridge must not cross any edge).
      let bridge = -1;
      let bridgeDist = Infinity;
      merged.forEach((p, k) => {
        const d = Math.hypot(p.x - holePt.x, p.y - holePt.y);
        if (d >= bridgeDist) return;
        const crosses = merged.some((q, m) =>
          segmentsCross(holePt, p, q, vecAt(merged, (m + 1) % merged.length)),
        );
        if (!crosses) {
          bridge = k;
          bridgeDist = d;
        }
      });
      if (bridge < 0) continue;
      const rotated = [...oriented.slice(start), ...oriented.slice(0, start)];
      merged = [
        ...merged.slice(0, bridge + 1),
        ...rotated,
        vecAt(rotated, 0),
        vecAt(merged, bridge),
        ...merged.slice(bridge + 1),
      ];
    }
    triangles.push(...earClip(merged));
  });
  return triangles;
}

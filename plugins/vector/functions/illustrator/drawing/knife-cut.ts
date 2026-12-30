import { fitAnchors } from '../fit-anchors';
import { flattenSubpath, newId, type Subpath, type Vec, type VectorNode } from '../model';
import { simplifyPolyline } from '../simplify-polyline';
import { asPath } from './as-path';
import { dist } from './dist';
import { segmentIntersection } from './segment-intersection';
import { simplifyClosedRing } from './simplify-closed-ring';
import { splitPolygon } from './split-polygon';

/**
 * Knife: freehand cut through objects (Alt = straight line between
 * the drag endpoints). Closed shapes split into two filled pieces;
 * open paths split at crossings.
 */
export function knifeCut(node: VectorNode, cutPoints: Vec[], straight = false): VectorNode[] {
  const path = asPath(node);
  if (!path || cutPoints.length < 2) return [node];
  const cut = straight
    ? [
        (() => {
          const a = cutPoints[0] ?? { x: 0, y: 0 };
          const b = cutPoints[cutPoints.length - 1] ?? a;
          const d = { x: b.x - a.x, y: b.y - a.y };
          const len = Math.hypot(d.x, d.y) || 1;
          const ext = 10000;
          return { x: a.x - (d.x / len) * ext, y: a.y - (d.y / len) * ext };
        })(),
        (() => {
          const a = cutPoints[0] ?? { x: 0, y: 0 };
          const b = cutPoints[cutPoints.length - 1] ?? a;
          const d = { x: b.x - a.x, y: b.y - a.y };
          const len = Math.hypot(d.x, d.y) || 1;
          const ext = 10000;
          return { x: b.x + (d.x / len) * ext, y: b.y + (d.y / len) * ext };
        })(),
      ]
    : cutPoints;
  const pieces: Subpath[][] = [];
  let changed = false;
  for (const sp of path.subpaths) {
    if (sp.closed) {
      const polygon = simplifyClosedRing(flattenSubpath(sp, 16), 0.25);
      const split = splitPolygon(polygon, cut);
      if (split) {
        changed = true;
        for (const side of split) pieces.push([{ closed: true, anchors: fitAnchors(side, true) }]);
        continue;
      }
      pieces.push([sp]);
    } else {
      const flat = flattenSubpath(sp, 16);
      const runs: Vec[][] = [];
      const flatFirst = flat[0];
      let current: Vec[] = flatFirst ? [flatFirst] : [];
      for (let i = 0; i < flat.length - 1; i++) {
        const flatA = flat[i];
        const flatB = flat[i + 1];
        if (!flatA || !flatB) continue;
        let crossed: Vec | null = null;
        for (let j = 0; j < cut.length - 1; j++) {
          const cutA = cut[j];
          const cutB = cut[j + 1];
          if (!cutA || !cutB) continue;
          const hit = segmentIntersection(flatA, flatB, cutA, cutB);
          if (hit) crossed = hit.point;
        }
        if (crossed) {
          current.push(crossed);
          runs.push(current);
          current = [crossed];
          changed = true;
        }
        current.push(flatB);
      }
      runs.push(current);
      for (const run of runs.filter((r) => {
        const runFirst = r[0];
        const runLast = r[r.length - 1];
        return (
          r.length >= 2 &&
          runFirst !== undefined &&
          runLast !== undefined &&
          dist(runFirst, runLast) > 0.01
        );
      }))
        pieces.push([{ closed: false, anchors: fitAnchors(simplifyPolyline(run, 0.5), false) }]);
    }
  }
  if (!changed) return [node];
  return pieces.map((subpaths, i) => ({
    ...path,
    id: i === 0 ? path.id : newId(),
    name: i === 0 ? path.name : `${path.name} (cut)`,
    subpaths,
  }));
}

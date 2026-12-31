import { fitAnchors } from '../fit-anchors';
import { flattenSubpath, type Subpath, type Vec } from '../model';
import { simplifyPolyline } from '../simplify-polyline';
import { distanceToStroke } from './distance-to-stroke';

/** Split a subpath into runs surviving outside the eraser stroke. */
export function eraseRuns(sp: Subpath, stroke: Vec[], radius: number): Subpath[] {
  const flat = flattenSubpath(sp, 24);
  const kept = flat.map((p) => distanceToStroke(p, stroke) > radius);
  if (kept.every(Boolean)) return [sp];
  const runs: Vec[][] = [];
  let current: Vec[] = [];
  const flatFirst = flat[0];
  const sequence = sp.closed && flatFirst ? [...flat, flatFirst] : flat;
  const flags = sp.closed && flatFirst ? [...kept, kept[0] ?? false] : kept;
  sequence.forEach((p, i) => {
    if (flags[i]) current.push(p);
    else if (current.length) {
      runs.push(current);
      current = [];
    }
  });
  if (current.length) runs.push(current);
  return runs
    .map((run) => simplifyPolyline(run, 0.5))
    .filter((run) => run.length >= 2)
    .map((run) => ({ closed: false, anchors: fitAnchors(run, false) }));
}

import type { Subpath, Vec } from './model-types';

/** Flatten Bézier subpaths to polygons (adaptive-enough fixed subdivision). */
export function flattenSubpath(sp: Subpath, steps = 24): Vec[] {
  const pts: Vec[] = [];
  const n = sp.anchors.length;
  if (n === 0) return pts;
  const segments = sp.closed ? n : n - 1;
  for (let i = 0; i < segments; i++) {
    const a = sp.anchors[i];
    const b = sp.anchors[(i + 1) % n];
    if (a === undefined || b === undefined) continue;
    const c1 = a.outHandle ?? a.point;
    const c2 = b.inHandle ?? b.point;
    const start = i === 0 ? 0 : 1;
    for (let s = start; s <= steps; s++) {
      const t = s / steps;
      const u = 1 - t;
      pts.push({
        x: u ** 3 * a.point.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t ** 3 * b.point.x,
        y: u ** 3 * a.point.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t ** 3 * b.point.y,
      });
    }
  }
  const firstAnchor = sp.anchors[0];
  if (segments === 0 && firstAnchor) pts.push(firstAnchor.point);
  return pts;
}

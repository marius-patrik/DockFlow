import type { Subpath, Vec } from './model';

/** Flatten a subpath to a polyline (cubic segments sampled). */
export function flattenSubpath(sub: Subpath, steps = 16): Vec[] {
  const pts: Vec[] = [];
  const anchors = sub.anchors;
  const firstAnchor = anchors[0];
  if (!firstAnchor) return pts;
  pts.push(firstAnchor.point);
  const count = sub.closed ? anchors.length : anchors.length - 1;
  for (let i = 0; i < count; i++) {
    const a = anchors[i];
    const b = anchors[(i + 1) % anchors.length];
    if (a === undefined || b === undefined) continue;
    if (a.outHandle || b.inHandle) {
      const p0 = a.point;
      const p1 = a.outHandle ?? a.point;
      const p2 = b.inHandle ?? b.point;
      const p3 = b.point;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const u = 1 - t;
        pts.push({
          x: u ** 3 * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t ** 3 * p3.x,
          y: u ** 3 * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t ** 3 * p3.y,
        });
      }
    } else {
      pts.push(b.point);
    }
  }
  return pts;
}

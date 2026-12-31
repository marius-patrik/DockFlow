import type { Vec } from '../model';
import { simplifyPolyline } from '../simplify-polyline';
import { dist } from './dist';

/** RDP for a closed ring: split at the farthest point so chains simplify. */
export function simplifyClosedRing(points: Vec[], tolerance: number): Vec[] {
  if (points.length < 4) return points;
  let far = 0;
  let farD = -1;
  const firstPoint = points[0] ?? { x: 0, y: 0 };
  points.forEach((p, i) => {
    const d = dist(p, firstPoint);
    if (d > farD) {
      farD = d;
      far = i;
    }
  });
  const a = simplifyPolyline(points.slice(0, far + 1), tolerance);
  const b = simplifyPolyline([...points.slice(far), firstPoint], tolerance);
  return [...a.slice(0, -1), ...b.slice(0, -1)];
}

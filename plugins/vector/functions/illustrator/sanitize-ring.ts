import type { Ring } from './pathfinder';

const ringArea = (ring: Ring): number => {
  let area = 0;
  for (let i = 0; i < ring.length; i++) {
    const [x1 = 0, y1 = 0] = ring[i] ?? [];
    const [x2 = 0, y2 = 0] = ring[(i + 1) % ring.length] ?? [];
    area += x1 * y2 - x2 * y1;
  }
  return area / 2;
};

/**
 * Boolean robustness (§6): drop duplicate/coincident points and
 * zero-area sliver rings before Clipper2 sees them; self-intersecting
 * and hole rings keep their meaning through the boolean.
 */
export function sanitizeRing(ring: Ring, epsilon = 1e-9): Ring {
  const points: Ring = [];
  for (const point of ring) {
    const last = points[points.length - 1];
    if (!last || Math.hypot(point[0] - last[0], point[1] - last[1]) > epsilon) {
      points.push(point);
    }
  }
  while (points.length > 1) {
    const firstPoint = points[0];
    const lastPoint = points[points.length - 1];
    if (!firstPoint || !lastPoint) break;
    if (Math.hypot(firstPoint[0] - lastPoint[0], firstPoint[1] - lastPoint[1]) > epsilon) break;
    points.pop();
  }
  if (points.length < 3) return [];
  // Signed area cancels on self-intersecting (bowtie) rings, so sliver
  // detection uses the bounding box: collinear rings have none.
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const bboxArea = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
  return bboxArea > epsilon && (Math.abs(ringArea(points)) > epsilon || bboxArea > 1) ? points : [];
}

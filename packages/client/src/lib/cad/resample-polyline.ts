import { samplePolyline } from './sample-polyline';
import type { Vec3 } from './surfaces';
import { finite } from './surfaces-finite';

/** `count` arc-length-even points along the polyline (endpoints kept). */
export function resamplePolyline(points: Vec3[], count: number): Vec3[] {
  const n = Math.min(1000, Math.max(2, Math.round(finite(count, 2))));
  return Array.from({ length: n }, (_, i) => samplePolyline(points, i / (n - 1)));
}

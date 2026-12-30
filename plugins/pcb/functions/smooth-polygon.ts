import type { Zone } from './board';
import type { Point } from './zones';

/** Chamfer/fillet every polygon corner by `radius` mm. */
export function smoothPolygon(
  polygon: Point[],
  smoothing: Zone['smoothing'],
  radius: number,
): Point[] {
  if (!smoothing || smoothing === 'none' || radius <= 0 || polygon.length < 3) return polygon;
  const out: Point[] = [];
  for (let i = 0; i < polygon.length; i++) {
    const prev = polygon[(i + polygon.length - 1) % polygon.length] as Point;
    const corner = polygon[i] as Point;
    const next = polygon[(i + 1) % polygon.length] as Point;
    const toward = (to: Point, distance: number): Point => {
      const length = Math.hypot(to[0] - corner[0], to[1] - corner[1]) || 1;
      const d = Math.min(distance, length / 2);
      return [
        corner[0] + ((to[0] - corner[0]) / length) * d,
        corner[1] + ((to[1] - corner[1]) / length) * d,
      ];
    };
    const a = toward(prev, radius);
    const b = toward(next, radius);
    if (smoothing === 'chamfer') {
      out.push(a, b);
    } else {
      // Quadratic arc approximation through the corner.
      for (let step = 0; step <= 6; step++) {
        const t = step / 6;
        out.push([
          (1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * corner[0] + t * t * b[0],
          (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * corner[1] + t * t * b[1],
        ]);
      }
    }
  }
  return out;
}

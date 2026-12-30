import type { Point } from './routing-types';
import { samePoint } from './same-point';

/**
 * Router snap/optimize settings applied to a candidate path (slice 42):
 * removeRedundant drops duplicate and collinear intermediate points;
 * optimize additionally collapses a dogleg whose endpoints are axis- or
 * diagonal-aligned into the direct segment.
 */
export function optimizeRoutePoints(
  points: Point[],
  options: { optimize: boolean; removeRedundant: boolean },
): Point[] {
  if (points.length < 3 || (!options.optimize && !options.removeRedundant)) return points;
  let result = points.filter((point, i) => i === 0 || !samePoint(point, points[i - 1] as Point));
  if (options.removeRedundant) {
    result = result.filter((point, i) => {
      if (i === 0 || i === result.length - 1) return true;
      const prev = result[i - 1] as Point;
      const next = result[i + 1] as Point;
      const cross =
        (point[0] - prev[0]) * (next[1] - prev[1]) - (point[1] - prev[1]) * (next[0] - prev[0]);
      const between =
        (point[0] - prev[0]) * (point[0] - next[0]) <= 0 &&
        (point[1] - prev[1]) * (point[1] - next[1]) <= 0;
      return !(Math.abs(cross) < 1e-9 && between);
    });
  }
  if (options.optimize && result.length > 2) {
    const start = result[0] as Point;
    const end = result[result.length - 1] as Point;
    const dx = Math.abs(end[0] - start[0]);
    const dy = Math.abs(end[1] - start[1]);
    if (dx < 1e-9 || dy < 1e-9 || Math.abs(dx - dy) < 1e-9) result = [start, end];
  }
  return result;
}

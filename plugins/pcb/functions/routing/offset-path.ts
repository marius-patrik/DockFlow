import type { Point } from './routing-types';

/** Offset a centreline path sideways by `offset` (mitered at corners). */
export function offsetPath(points: Point[], offset: number): Point[] {
  return points.map((point, i) => {
    const prev = points[Math.max(0, i - 1)] as Point;
    const next = points[Math.min(points.length - 1, i + 1)] as Point;
    const direction: Point = [next[0] - prev[0], next[1] - prev[1]];
    const norm = Math.hypot(direction[0], direction[1]) || 1;
    return [
      point[0] + (-direction[1] / norm) * offset,
      point[1] + (direction[0] / norm) * offset,
    ] as Point;
  });
}

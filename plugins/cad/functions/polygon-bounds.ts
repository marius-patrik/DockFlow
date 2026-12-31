import type { Point } from './electronics';

export function polygonBounds(polygon: Point[]) {
  const xs = polygon.map((p) => p[0]);
  const ys = polygon.map((p) => p[1]);
  return {
    min: [Math.min(...xs), Math.min(...ys)] as Point,
    max: [Math.max(...xs), Math.max(...ys)] as Point,
  };
}

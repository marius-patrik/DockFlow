import type { Point } from './schematic-wiring';

export function segmentProjection(
  point: Point,
  a: Point,
  b: Point,
): { point: Point; distance: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const lengthSq = dx * dx + dy * dy;
  const t =
    lengthSq === 0
      ? 0
      : Math.max(0, Math.min(1, ((point[0] - a[0]) * dx + (point[1] - a[1]) * dy) / lengthSq));
  const projected: Point = [a[0] + t * dx, a[1] + t * dy];
  return {
    point: projected,
    distance: Math.hypot(point[0] - projected[0], point[1] - projected[1]),
  };
}

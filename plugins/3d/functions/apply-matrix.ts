import type { Point } from './tracking';

export function applyMatrix(m: number[], p: Point): Point {
  const w = (m[6] ?? 0) * p.x + (m[7] ?? 0) * p.y + (m[8] ?? 1);
  return {
    x: ((m[0] ?? 1) * p.x + (m[1] ?? 0) * p.y + (m[2] ?? 0)) / w,
    y: ((m[3] ?? 0) * p.x + (m[4] ?? 1) * p.y + (m[5] ?? 0)) / w,
  };
}

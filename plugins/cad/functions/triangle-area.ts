import type { CadVec3 } from './viewport-types';

export function triangleArea(a: CadVec3, b: CadVec3, c: CadVec3): number {
  const u: CadVec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const v: CadVec3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  return (
    Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2
  );
}

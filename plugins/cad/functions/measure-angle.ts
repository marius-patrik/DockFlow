import { normalize } from './normalize';
import { clamp } from './viewport-clamp';
import type { CadVec3 } from './viewport-types';

export function measureAngle(a: CadVec3, vertex: CadVec3, b: CadVec3): number {
  const u = normalize([a[0] - vertex[0], a[1] - vertex[1], a[2] - vertex[2]]);
  const v = normalize([b[0] - vertex[0], b[1] - vertex[1], b[2] - vertex[2]]);
  const dot = clamp(u[0] * v[0] + u[1] * v[1] + u[2] * v[2], -1, 1);
  return (Math.acos(dot) * 180) / Math.PI;
}

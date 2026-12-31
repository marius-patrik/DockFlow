import type { CadVec3 } from './viewport-types';

export function normalize(v: CadVec3): CadVec3 {
  const length = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / length, v[1] / length, v[2] / length];
}

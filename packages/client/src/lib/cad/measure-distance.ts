import type { CadVec3 } from './viewport-types';

export function measureDistance(
  a: CadVec3,
  b: CadVec3,
): {
  distance: number;
  delta: CadVec3;
} {
  const delta: CadVec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  return { distance: Math.hypot(...delta), delta };
}

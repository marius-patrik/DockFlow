import { length } from './evaluate-curve-length';
import { scale } from './evaluate-curve-scale';
import type { Vec3 } from './scene-types';

export const normalize = (a: Vec3): Vec3 => {
  const len = length(a);
  return len > 1e-12 ? scale(a, 1 / len) : [0, 0, 0];
};

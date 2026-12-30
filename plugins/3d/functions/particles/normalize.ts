import type { Vec3 } from '../scene-types';
import { length } from './length';
import { scale } from './scale';

export const normalize = (a: Vec3, fallback: Vec3 = [0, 1, 0]): Vec3 => {
  const len = length(a);
  return len > 1e-9 ? scale(a, 1 / len) : [...fallback];
};

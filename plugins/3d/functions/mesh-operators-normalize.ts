import { length } from './mesh-operators-length';
import { scale } from './mesh-operators-scale';
import type { Vec3 } from './scene-types';

export const normalize = (a: Vec3): Vec3 => {
  const len = length(a) || 1;
  return scale(a, 1 / len);
};

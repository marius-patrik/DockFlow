import type { Vec3 } from './form-types';
import { length } from './length';
import { scale } from './scale';

export const unit = (a: Vec3): Vec3 => {
  const len = length(a);
  return len < 1e-12 ? [0, 0, 1] : scale(a, 1 / len);
};

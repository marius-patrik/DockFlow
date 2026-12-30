import type { Vec3 } from './surfaces';
import { length } from './surfaces-length';
import { scale } from './surfaces-scale';

export const unit = (v: Vec3, fallback: Vec3): Vec3 => {
  const len = length(v);
  return len > 1e-12 ? scale(v, 1 / len) : fallback;
};

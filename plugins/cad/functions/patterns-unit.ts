import type { Vec3 } from './patterns';
import { length } from './patterns-length';

export const unit = (v: Vec3, fallback: Vec3): Vec3 => {
  const len = length(v);
  return len > 1e-12 ? [v[0] / len, v[1] / len, v[2] / len] : fallback;
};

import type { Vec3 } from '../scene-types';
import { length } from './length';

export const normalize3 = (a: Vec3): Vec3 => {
  const len = length(a) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};

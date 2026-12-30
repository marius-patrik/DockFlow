import type { Vec3 } from '../scene-types';
import { length3 } from './length3';

export const normalize3 = (a: Vec3): Vec3 => {
  const len = length3(a) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};

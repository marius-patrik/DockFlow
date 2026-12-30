import type { Vec3 } from './drawing-types';
import { length3 } from './length3';

export const normalize = (a: Vec3): Vec3 => {
  const len = length3(a) || 1;
  return [a[0] / len, a[1] / len, a[2] / len];
};

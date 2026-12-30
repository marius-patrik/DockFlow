import type { Vec3 } from './form-types';

export const reflect = (point: Vec3, plane: 'XY' | 'XZ' | 'YZ'): Vec3 =>
  plane === 'XY'
    ? [point[0], point[1], -point[2]]
    : plane === 'XZ'
      ? [point[0], -point[1], point[2]]
      : [-point[0], point[1], point[2]];

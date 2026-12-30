import type { Vec3 } from './form-types';

export const length = (a: Vec3): number => Math.hypot(a[0], a[1], a[2]);

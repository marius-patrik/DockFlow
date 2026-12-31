import type { Vec3 } from '../scene-types';

export const length = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

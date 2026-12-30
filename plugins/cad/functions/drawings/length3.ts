import type { Vec3 } from './drawing-types';

export const length3 = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

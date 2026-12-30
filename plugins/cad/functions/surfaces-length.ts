import type { Vec3 } from './surfaces';

export const length = (v: Vec3): number => Math.hypot(v[0], v[1], v[2]);

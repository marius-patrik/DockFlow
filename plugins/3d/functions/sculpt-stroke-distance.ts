import type { Vec3 } from './scene-types';
import { sub } from './sculpt-stroke-sub';

export const distance = (a: Vec3, b: Vec3) => Math.hypot(...sub(a, b));

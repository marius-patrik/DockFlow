import { dot } from './physics-dot';
import type { Vec3 } from './scene-types';

export const length = (a: Vec3) => Math.sqrt(dot(a, a));

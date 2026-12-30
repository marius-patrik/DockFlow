import { add } from './evaluate-curve-add';
import { scale } from './evaluate-curve-scale';
import { sub } from './evaluate-curve-sub';
import type { Vec3 } from './scene-types';

export const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, scale(sub(b, a), t));

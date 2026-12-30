import { add } from './bevel-loop-cut-add';
import { scale } from './bevel-loop-cut-scale';
import { sub } from './bevel-loop-cut-sub';
import type { Vec3 } from './scene-types';

export const lerp = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, scale(sub(b, a), t));

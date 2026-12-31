import type { Vec3 } from '../scene-types';
import { add } from './add';
import { scale } from './scale';
import { sub } from './sub';

export const lerpVec = (a: Vec3, b: Vec3, t: number): Vec3 => add(a, scale(sub(b, a), t));

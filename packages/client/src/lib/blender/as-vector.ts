import { asColor } from './as-color';
import type { Vec3 } from './scene-types';
import type { Value } from './shader-evaluate-shared';

export function asVector(value: Value | undefined, fallback: Vec3): Vec3 {
  return asColor(value, fallback);
}

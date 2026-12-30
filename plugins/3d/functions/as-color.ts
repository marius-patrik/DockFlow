import type { Vec3 } from './scene-types';
import type { Value } from './shader-evaluate-shared';

export function asColor(value: Value | undefined, fallback: Vec3): Vec3 {
  if (!value) return fallback;
  if (value.kind === 'color' || value.kind === 'vector') return value.value;
  if (value.kind === 'float') return [value.value, value.value, value.value];
  return fallback;
}

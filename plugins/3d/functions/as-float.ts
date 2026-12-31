import { luminance } from './luminance';
import type { Value } from './shader-evaluate-shared';

export function asFloat(value: Value | undefined, fallback: number): number {
  if (!value) return fallback;
  if (value.kind === 'float') return value.value;
  if (value.kind === 'color' || value.kind === 'vector') return luminance(value.value);
  return fallback;
}

import type { Vec3 } from '../scene-types';
import { clamp } from './paint-types';

/** Gradient palette sample: stops evenly spaced, linear between. */
export function gradientPaletteColor(stops: Vec3[], t: number): Vec3 {
  if (stops.length === 0) return [1, 1, 1];
  if (stops.length === 1) return [...(stops[0] as Vec3)] as Vec3;
  const pos = clamp(t, 0, 1) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(pos));
  const f = pos - i;
  const a = stops[i] as Vec3;
  const b = stops[i + 1] as Vec3;
  return [0, 1, 2].map(
    (axis) => (a[axis] as number) + ((b[axis] as number) - (a[axis] as number)) * f,
  ) as Vec3;
}

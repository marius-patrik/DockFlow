import type { Vec3 } from '@/lib/blender/scene-types/object-types';

/** Rotate a vector around a coordinate axis (radial symmetry). */
export function rotateAroundAxis(v: Vec3, axis: number, angle: number): Vec3 {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const [a, b] = axis === 0 ? [1, 2] : axis === 1 ? [2, 0] : [0, 1];
  const out = [...v] as Vec3;
  out[a] = (v[a] as number) * cos - (v[b] as number) * sin;
  out[b] = (v[a] as number) * sin + (v[b] as number) * cos;
  return out;
}

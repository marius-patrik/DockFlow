import type { Vec3 } from '../scene-types';
import type { FieldValue } from './geometry-node-catalogue';
import { toNumber } from './to-number';

export function toVec3(v: FieldValue | undefined, fallback: Vec3 = [0, 0, 0]): Vec3 {
  if (Array.isArray(v)) return [toNumber(v[0]), toNumber(v[1]), toNumber(v[2])];
  if (typeof v === 'number') return [v, v, v];
  if (typeof v === 'boolean') return v ? [1, 1, 1] : [0, 0, 0];
  return [...fallback] as Vec3;
}

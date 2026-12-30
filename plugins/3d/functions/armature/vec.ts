import type { Vec3 } from '../scene-types';
import { num } from './num';

export const vec = (value: unknown, fallback: Vec3): Vec3 =>
  Array.isArray(value) && value.length === 3
    ? [num(value[0], fallback[0]), num(value[1], fallback[1]), num(value[2], fallback[2])]
    : [...fallback];

import type { Vec3 } from './scene-types';
import { clampNum } from './worlds-clamp-num';

export const color3 = (value: unknown, fallback: Vec3): Vec3 =>
  Array.isArray(value)
    ? ([0, 1, 2].map((i) => clampNum(value[i], 0, 100, fallback[i] as number)) as Vec3)
    : [...fallback];

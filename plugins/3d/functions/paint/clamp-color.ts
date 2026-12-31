import type { Vec3 } from '../scene-types';
import { clamp } from './paint-types';

export const clampColor = (color: Vec3 | undefined, fallback: Vec3): Vec3 => [
  clamp(color?.[0] ?? fallback[0], 0, 1),
  clamp(color?.[1] ?? fallback[1], 0, 1),
  clamp(color?.[2] ?? fallback[2], 0, 1),
];

import type { Vec3 } from './surface';
import { vec } from './surface-vec';

export const points = (value: unknown): Vec3[] =>
  Array.isArray(value)
    ? value
        .map(vec)
        .filter((p): p is Vec3 => p !== null)
        .slice(0, 512)
    : [];

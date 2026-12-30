import type { Vec3 } from './surface';

export const vec = (value: unknown): Vec3 | null =>
  Array.isArray(value) && value.length === 3 && value.every((v) => Number.isFinite(v))
    ? [value[0] as number, value[1] as number, value[2] as number]
    : null;

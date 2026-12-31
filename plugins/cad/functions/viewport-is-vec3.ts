import type { CadVec3 } from './viewport-types';

export function isVec3(value: unknown): value is CadVec3 {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every((n) => typeof n === 'number' && Number.isFinite(n))
  );
}

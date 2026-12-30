import { MAX_STRING_LENGTH } from './bounded-json';

export function isBoundedJsonScalar(value: unknown): boolean | null {
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'string') return value.length <= MAX_STRING_LENGTH;
  if (typeof value === 'number') return Number.isFinite(value);
  return null;
}

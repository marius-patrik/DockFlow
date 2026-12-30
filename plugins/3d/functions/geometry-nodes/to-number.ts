import type { FieldValue } from './geometry-node-catalogue';

export function toNumber(v: FieldValue | undefined, fallback = 0): number {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return fallback;
}

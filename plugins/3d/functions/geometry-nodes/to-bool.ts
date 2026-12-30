import type { FieldValue } from './geometry-node-catalogue';

export function toBool(v: FieldValue | undefined, fallback = false): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  return fallback;
}

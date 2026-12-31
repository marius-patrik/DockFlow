import { MAX_STACKING_ORDER } from './stacking-order';

/** Parse persisted stacking order defensively; junk recovers empty. */
export function parseStackingOrder(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [
    ...new Set(value.filter((id): id is string => typeof id === 'string' && id.length > 0)),
  ].slice(-MAX_STACKING_ORDER);
}

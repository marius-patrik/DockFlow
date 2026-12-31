import { parseStackingOrder } from './parse-stacking-order';
import { MAX_STACKING_ORDER } from './stacking-order';

/**
 * Reconcile the persisted order with the windows that exist now:
 * known keys keep their relative order, missing windows append on
 * top in the order given, stale keys drop.
 */
export function normalizeStackingOrder(order: string[], windowKeys: string[]): string[] {
  const present = new Set(windowKeys);
  const kept = parseStackingOrder(order).filter((key) => present.has(key));
  const known = new Set(kept);
  for (const key of windowKeys) {
    if (!known.has(key)) kept.push(key);
  }
  return kept.slice(-MAX_STACKING_ORDER);
}

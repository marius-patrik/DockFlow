import { parseStackingOrder } from './parse-stacking-order';

/** Position readout for the overview: 1 = bottom, count = top. */
export function stackingPosition(
  order: string[],
  key: string,
): { position: number; count: number } | null {
  const normalized = parseStackingOrder(order);
  const index = normalized.indexOf(key);
  if (index === -1) return null;
  return { position: index + 1, count: normalized.length };
}

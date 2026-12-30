import { parseStackingOrder } from './parse-stacking-order';
import { STACKING_BASE_Z } from './stacking-order';

/**
 * Z-index for one window: normal windows stack from the base in
 * order; always-on-top windows stack above all normal windows,
 * keeping their relative order. Unknown keys sit at the base.
 */
export function stackingZIndex(
  order: string[],
  key: string,
  alwaysOnTopKeys: ReadonlySet<string>,
): number {
  const normalized = parseStackingOrder(order);
  const index = normalized.indexOf(key);
  if (index === -1) return STACKING_BASE_Z;
  if (!alwaysOnTopKeys.has(key)) {
    const below = normalized.slice(0, index).filter((entry) => !alwaysOnTopKeys.has(entry));
    return STACKING_BASE_Z + below.length;
  }
  const normalCount = normalized.filter((entry) => !alwaysOnTopKeys.has(entry)).length;
  const belowOnTop = normalized
    .slice(0, index)
    .filter((entry) => alwaysOnTopKeys.has(entry)).length;
  return STACKING_BASE_Z + normalCount + belowOnTop;
}

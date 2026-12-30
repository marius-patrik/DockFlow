import { syncArrays } from './appearance-stack-sync-arrays';
import type { Appearance } from './model';
import { repairedStackOrder } from './repaired-stack-order';

/** Drag reorder: move a row to a new top-first index (opacity pinned). */
export function reorderAppearanceRow(
  appearance: Appearance,
  rowId: string,
  toIndex: number,
): Appearance {
  const order = repairedStackOrder(appearance);
  const from = order.indexOf(rowId);
  if (from < 0) return appearance;
  order.splice(from, 1);
  const target = Math.min(order.length, Math.max(0, Math.trunc(toIndex) || 0));
  order.splice(target, 0, rowId);
  return syncArrays(appearance, order);
}

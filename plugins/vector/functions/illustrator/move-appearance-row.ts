import type { Appearance } from './model';
import { reorderAppearanceRow } from './reorder-appearance-row';
import { repairedStackOrder } from './repaired-stack-order';

export function moveAppearanceRow(
  appearance: Appearance,
  rowId: string,
  delta: -1 | 1,
): Appearance {
  const order = repairedStackOrder(appearance);
  const index = order.indexOf(rowId);
  if (index < 0) return appearance;
  return reorderAppearanceRow(appearance, rowId, index + delta);
}

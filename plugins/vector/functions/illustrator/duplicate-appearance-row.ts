import { syncArrays } from './appearance-stack-sync-arrays';
import { type Appearance, newId } from './model';
import { repairedStackOrder } from './repaired-stack-order';

/** Duplicate an item/effect row directly above itself (Alt-drag copy). */
export function duplicateAppearanceRow(appearance: Appearance, rowId: string): Appearance {
  const order = repairedStackOrder(appearance);
  const index = order.indexOf(rowId);
  if (index < 0) return appearance;
  const item = appearance.items.find((entry) => entry.id === rowId);
  const effect = (appearance.effects ?? []).find((entry) => entry.id === rowId);
  if (!item && !effect) return appearance;
  const copyId = newId(item ? item.kind : 'effect');
  const next: Appearance = {
    ...appearance,
    items: item
      ? [...appearance.items, { ...structuredClone(item), id: copyId }]
      : appearance.items,
    effects: effect
      ? [...(appearance.effects ?? []), { ...structuredClone(effect), id: copyId }]
      : appearance.effects,
  };
  order.splice(index, 0, copyId);
  return syncArrays(next, order);
}

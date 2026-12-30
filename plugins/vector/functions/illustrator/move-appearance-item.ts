import type { Appearance, AppearanceItem } from './model';

/** Move an item one step toward the top (-1) or bottom (+1) of the stack. */
export function moveAppearanceItem(
  appearance: Appearance,
  itemId: string,
  delta: -1 | 1,
): Appearance {
  const index = appearance.items.findIndex((i) => i.id === itemId);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= appearance.items.length) return appearance;
  const items = [...appearance.items];
  const [moved] = items.splice(index, 1);
  items.splice(target, 0, moved as AppearanceItem);
  return { ...appearance, items };
}

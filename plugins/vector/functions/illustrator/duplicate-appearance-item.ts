import { type Appearance, type AppearanceItem, newId } from './model';

export function duplicateAppearanceItem(appearance: Appearance, itemId: string): Appearance {
  const index = appearance.items.findIndex((i) => i.id === itemId);
  if (index < 0) return appearance;
  const copy = structuredClone(appearance.items[index]) as AppearanceItem;
  copy.id = newId(copy.kind);
  const items = [...appearance.items];
  items.splice(index, 0, copy);
  return { ...appearance, items };
}

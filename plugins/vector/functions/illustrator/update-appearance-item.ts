import type { Appearance, AppearanceItem } from './model';

export function updateAppearanceItem(
  appearance: Appearance,
  itemId: string,
  patch: Partial<AppearanceItem>,
): Appearance {
  return {
    ...appearance,
    items: appearance.items.map((i) => (i.id === itemId ? { ...i, ...patch } : i)),
  };
}

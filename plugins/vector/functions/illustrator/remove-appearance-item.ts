import type { Appearance } from './model';

export function removeAppearanceItem(appearance: Appearance, itemId: string): Appearance {
  return { ...appearance, items: appearance.items.filter((i) => i.id !== itemId) };
}

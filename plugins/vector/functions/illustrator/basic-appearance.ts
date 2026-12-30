import type { Appearance, AppearanceItem } from './model';

/** Reduce to basic appearance: topmost visible fill + stroke only. */
export function basicAppearance(appearance: Appearance): Appearance {
  const fill = appearance.items.find((i) => i.kind === 'fill' && i.visible);
  const stroke = appearance.items.find((i) => i.kind === 'stroke' && i.visible);
  return {
    opacity: appearance.opacity,
    items: [stroke, fill].filter((i): i is AppearanceItem => Boolean(i)),
  };
}

import { type Appearance, fillItem, type Paint, strokeItem } from './model';
import { updateAppearanceItem } from './update-appearance-item';

export function setProxyPaint(
  appearance: Appearance,
  kind: 'fill' | 'stroke',
  paint: Paint,
): Appearance {
  const index = appearance.items.findIndex((i) => i.kind === kind);
  if (index < 0) {
    const item = kind === 'fill' ? fillItem(paint) : strokeItem(paint);
    return { ...appearance, items: [item, ...appearance.items] };
  }
  const existing = appearance.items[index];
  if (!existing) return appearance;
  return updateAppearanceItem(appearance, existing.id, { paint });
}

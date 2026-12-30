import { type Appearance, fillItem, solidPaint, strokeItem } from './model';

export function addAppearanceItem(appearance: Appearance, kind: 'fill' | 'stroke'): Appearance {
  const item =
    kind === 'fill' ? fillItem(solidPaint('#e03131')) : strokeItem(solidPaint('#1c1c1e'), 3);
  return { ...appearance, items: [item, ...appearance.items] };
}

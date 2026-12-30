import { fillItem } from './fill-item';
import type { Appearance } from './model-types';
import { solidPaint } from './solid-paint';
import { strokeItem } from './stroke-item';

export const defaultAppearance = (): Appearance => ({
  items: [strokeItem(solidPaint('#1c1c1e')), fillItem(solidPaint('#4f8ff7'))],
  opacity: 1,
});

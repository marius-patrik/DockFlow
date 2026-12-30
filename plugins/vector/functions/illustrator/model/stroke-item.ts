import { defaultStrokeStyle } from './default-stroke-style';
import { newId } from './model-entities';
import type { AppearanceItem, Paint } from './model-types';

export const strokeItem = (paint: Paint, weight = 1.5): AppearanceItem => ({
  id: newId('stroke'),
  kind: 'stroke',
  paint,
  opacity: 1,
  blendMode: 'normal',
  visible: true,
  stroke: defaultStrokeStyle(weight),
});

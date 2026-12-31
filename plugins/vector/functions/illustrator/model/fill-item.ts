import { newId } from './model-entities';
import type { AppearanceItem, Paint } from './model-types';

export const fillItem = (paint: Paint): AppearanceItem => ({
  id: newId('fill'),
  kind: 'fill',
  paint,
  opacity: 1,
  blendMode: 'normal',
  visible: true,
});

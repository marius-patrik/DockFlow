import { metaballElementField } from './metaball-element-field';
import type { BlenderMetaballElement, Vec3 } from './scene-types';

export function metaballField(elements: BlenderMetaballElement[], point: Vec3): number {
  let total = 0;
  for (const element of elements) total += metaballElementField(element, point);
  return total;
}

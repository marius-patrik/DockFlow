import { normalisedDistance } from './evaluate-metaball-normalised-distance';
import { rotateInverse } from './evaluate-metaball-rotate-inverse';
import { sub } from './evaluate-metaball-sub';
import type { BlenderMetaballElement, Vec3 } from './scene-types';

export function metaballElementField(element: BlenderMetaballElement, point: Vec3): number {
  const local = rotateInverse(element.rotation, sub(point, element.co));
  const q = normalisedDistance(element, local);
  if (q >= 1) return 0;
  const value = (1 - q * q) ** Math.max(element.stiffness, 0.01);
  return element.negative ? -value : value;
}

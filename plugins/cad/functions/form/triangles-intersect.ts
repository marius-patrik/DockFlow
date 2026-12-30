import type { Vec3 } from './form-types';
import { segmentIntersectsTriangle } from './segment-intersects-triangle';

export function trianglesIntersect(first: Vec3[], second: Vec3[]): boolean {
  for (let i = 0; i < 3; i++) {
    if (segmentIntersectsTriangle(first[i] as Vec3, first[(i + 1) % 3] as Vec3, second))
      return true;
    if (segmentIntersectsTriangle(second[i] as Vec3, second[(i + 1) % 3] as Vec3, first))
      return true;
  }
  return false;
}

import type { Vec } from './model';
import { pointInRing } from './point-in-ring';

/** Even-odd containment across a face's rings (outer + holes). */
export function pointInFace(point: Vec, rings: Vec[][]): boolean {
  return rings.filter((ring) => pointInRing(point, ring)).length % 2 === 1;
}

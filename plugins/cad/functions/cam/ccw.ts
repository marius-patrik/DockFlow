import type { Pt } from './cam-catalogue';
import { signedArea } from './signed-area';

export function ccw(points: Pt[]): Pt[] {
  return signedArea(points) < 0 ? [...points].reverse() : points;
}

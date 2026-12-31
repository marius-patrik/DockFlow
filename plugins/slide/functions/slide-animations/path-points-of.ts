import type { SlideAnimationEntry } from '../slide-model';
import { defaultPathPoints } from './default-path-points';

export function pathPointsOf(entry: SlideAnimationEntry): { x: number; y: number }[] {
  const points =
    entry.pathPoints.length >= 2 ? entry.pathPoints : defaultPathPoints(entry.pathKind);
  return entry.pathReversed ? [...points].reverse() : points;
}

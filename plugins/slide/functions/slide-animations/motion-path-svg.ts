import type { SlideAnimationEntry } from '../slide-model';
import { pathPointsOf } from './path-points-of';

export function motionPathSvg(entry: SlideAnimationEntry, scalePxPerIn = 96): string {
  const points = pathPointsOf(entry);
  const d = points
    .map(
      (p, i) =>
        `${i === 0 ? 'M' : 'L'} ${(p.x * scalePxPerIn).toFixed(1)} ${(p.y * scalePxPerIn).toFixed(1)}`,
    )
    .join(' ');
  return entry.pathClosed ? `${d} Z` : d;
}

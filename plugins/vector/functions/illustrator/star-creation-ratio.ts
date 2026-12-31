import type { Vec } from './model';
import { clamp } from './shape-widgets-clamp';
import { starStraightSideRatio } from './star-straight-side-ratio';

/**
 * Star creation modifiers: Alt gives straight sides; Ctrl freezes the
 * outer radius (the bounds at Ctrl-press) and the pointer distance
 * from the centre sets the inner ratio.
 */
export function starCreationRatio(
  points: number,
  options: { alt?: boolean; ctrl?: boolean; centre?: Vec; outerRadius?: number; point?: Vec },
): number | undefined {
  if (options.alt) return starStraightSideRatio(points);
  if (options.ctrl && options.centre && options.point && options.outerRadius) {
    return clamp(
      Math.hypot(options.point.x - options.centre.x, options.point.y - options.centre.y) /
        Math.max(1, options.outerRadius),
      0.01,
      0.99,
    );
  }
  return undefined;
}

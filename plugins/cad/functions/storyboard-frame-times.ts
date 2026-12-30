import { normalizeStoryboard } from './normalize-storyboard';
import type { CadStoryboard } from './render-types';

/** Frame timestamps for publishing (inclusive end frame). */
export function storyboardFrameTimes(storyboard: CadStoryboard): number[] {
  const normalized = normalizeStoryboard(storyboard);
  const frames = Math.max(2, Math.round(normalized.durationSec * normalized.fps) + 1);
  return Array.from({ length: frames }, (_, index) =>
    Math.min(normalized.durationSec, index / normalized.fps),
  );
}

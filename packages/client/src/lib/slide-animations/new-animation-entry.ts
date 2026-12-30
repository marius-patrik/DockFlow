import type { SlideAnimationEntry } from '../slide-model';
import { defaultPathPoints } from './default-path-points';
import { isClosedPathKind } from './is-closed-path-kind';
import { normalizeAnimationEntry } from './normalize-animation-entry';
import type { AnimationCategory } from './part-01';

let entryCounter = 0;

export function newAnimationEntry(
  category: AnimationCategory,
  effect: string,
  patch: Partial<SlideAnimationEntry> = {},
): SlideAnimationEntry {
  entryCounter += 1;
  return normalizeAnimationEntry({
    id: `anim-${Date.now().toString(36)}-${entryCounter}`,
    category,
    effect,
    start: 'on-click',
    durationMs: category === 'path' ? 2000 : 500,
    pathKind: category === 'path' ? effect : '',
    pathPoints: category === 'path' ? defaultPathPoints(effect) : [],
    pathClosed: category === 'path' && isClosedPathKind(effect),
    ...patch,
  });
}

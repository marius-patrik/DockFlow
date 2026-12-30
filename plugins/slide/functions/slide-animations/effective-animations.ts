import type { SlideAnimationEntry, SlideShape } from '../slide-model';
import { normalizeAnimationEntry } from './normalize-animation-entry';

/** Effective list: animations array, else legacy single effect. */
export function effectiveAnimations(shape: SlideShape): SlideAnimationEntry[] {
  if (shape.animations.length > 0) return shape.animations.map(normalizeAnimationEntry);
  if (shape.animation.effect === 'none') return [];
  return [
    normalizeAnimationEntry({
      id: `${shape.id}-legacy`,
      category: 'entrance',
      effect: shape.animation.effect,
      start: shape.animation.start,
      durationMs: shape.animation.durationMs,
      delayMs: shape.animation.delayMs,
    }),
  ];
}

import type { SlideAnimationEntry, SlideShape } from '../slide-model';
import { normalizeAnimationEntry } from './normalize-animation-entry';

/** Write list back + mirror first entrance into legacy field. */
export function withAnimations(shape: SlideShape, list: SlideAnimationEntry[]): SlideShape {
  const animations = list.slice(0, 50).map(normalizeAnimationEntry);
  const firstEntrance = animations.find((a) => a.category === 'entrance');
  const legacyEffects = ['appear', 'fade', 'fly-in', 'zoom', 'wipe'] as const;
  const legacy = firstEntrance
    ? {
        effect: (legacyEffects as readonly string[]).includes(firstEntrance.effect)
          ? (firstEntrance.effect as (typeof legacyEffects)[number])
          : ('fade' as const),
        start: firstEntrance.start,
        durationMs: firstEntrance.durationMs,
        delayMs: firstEntrance.delayMs,
      }
    : { effect: 'none' as const, start: 'on-click' as const, durationMs: 500, delayMs: 0 };
  return { ...shape, animations, animation: legacy };
}

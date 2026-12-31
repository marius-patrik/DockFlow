import { type SlideAnimationEntry, slideAnimationEntrySchema } from '../slide-model';
import { animationEffectInfo } from './animation-effect-info';
import { ANIMATION_CATALOGUE, ANIMATION_SOUNDS } from './part-01';

/** Junk-tolerant normalize: unknown effect falls back per category,
 * direction pruned when the effect does not take one. */
export function normalizeAnimationEntry(raw: Partial<SlideAnimationEntry>): SlideAnimationEntry {
  const parsed = slideAnimationEntrySchema.parse(raw ?? {});
  const info =
    animationEffectInfo(parsed.category, parsed.effect) ??
    ANIMATION_CATALOGUE.find((e) => e.category === parsed.category);
  const effect = info?.id ?? 'fade';
  return {
    ...parsed,
    effect,
    direction: info?.takesDirection ? parsed.direction : 'none',
    sound: ANIMATION_SOUNDS.includes(parsed.sound) ? parsed.sound : 'none',
    pathKind: parsed.category === 'path' ? parsed.pathKind || effect : '',
    triggerShapeId: parsed.triggerKind === 'click-shape' ? parsed.triggerShapeId : '',
    triggerBookmark: parsed.triggerKind === 'bookmark' ? parsed.triggerBookmark : '',
  };
}

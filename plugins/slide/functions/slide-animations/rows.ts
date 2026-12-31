import type { AnimationCategory, AnimationEffectInfo, Row } from './part-01';

export function rows(category: AnimationCategory, list: Row[]): AnimationEffectInfo[] {
  return list.map(([id, label, tier, presetId, motion, dir]) => ({
    id,
    label,
    category,
    tier,
    presetId,
    motion,
    takesDirection: dir === true,
  }));
}

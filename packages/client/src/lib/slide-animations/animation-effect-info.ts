import { ANIMATION_CATALOGUE, type AnimationCategory, type AnimationEffectInfo } from './part-01';

export function animationEffectInfo(
  category: AnimationCategory,
  effect: string,
): AnimationEffectInfo | undefined {
  return ANIMATION_CATALOGUE.find((e) => e.category === category && e.id === effect);
}

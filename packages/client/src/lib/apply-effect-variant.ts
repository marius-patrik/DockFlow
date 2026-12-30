import { EFFECT_VARIANTS } from './slide-design';
import type { SlideTheme } from './slide-model';

export function applyEffectVariant(theme: SlideTheme, variantId: string): SlideTheme {
  const variant = EFFECT_VARIANTS.find((v) => v.id === variantId);
  if (!variant) return theme;
  return { ...theme, effects: variant.id, variant: variantId };
}

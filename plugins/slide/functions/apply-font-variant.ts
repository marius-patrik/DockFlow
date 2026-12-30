import { FONT_VARIANTS } from './slide-design';
import type { SlideTheme } from './slide-model';

export function applyFontVariant(theme: SlideTheme, variantId: string): SlideTheme {
  const variant = FONT_VARIANTS.find((v) => v.id === variantId);
  if (!variant) return theme;
  return { ...theme, headingFont: variant.heading, bodyFont: variant.body, variant: variantId };
}

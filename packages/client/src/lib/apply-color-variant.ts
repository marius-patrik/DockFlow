import { COLOR_VARIANTS } from '@dockflow/plugin-slide/functions/slide-design';
import type { SlideTheme } from '@dockflow/plugin-slide/functions/slide-model';
import { themeColors } from './theme-colors';
import { withThemeColors } from './with-theme-colors';

export function applyColorVariant(theme: SlideTheme, variantId: string): SlideTheme {
  const variant = COLOR_VARIANTS.find((v) => v.id === variantId);
  if (!variant) return theme;
  const colors = themeColors(theme);
  variant.accents.forEach((accent, i) => {
    colors[4 + i] = accent;
  });
  colors[10] = variant.accents[0] ?? colors[10] ?? '';
  return { ...withThemeColors(theme, colors), variant: variantId };
}

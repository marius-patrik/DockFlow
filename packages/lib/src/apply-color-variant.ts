import { COLOR_VARIANTS } from '@dockflow/lib/slide/slide-design';
import type { SlideTheme } from '@dockflow/lib/slide/slide-model';
import { themeColors } from '@dockflow/lib/theme-colors';
import { withThemeColors } from '@dockflow/lib/with-theme-colors';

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

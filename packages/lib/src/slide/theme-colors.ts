import { deriveThemeColors } from '@dockflow/lib/slide/derive-theme-colors';
import { THEME_COLOR_SLOTS } from '@dockflow/lib/slide/slide-design';
import type { SlideTheme } from '@dockflow/lib/slide/slide-model';

export function themeColors(theme: SlideTheme): string[] {
  const derived = deriveThemeColors(theme);
  return THEME_COLOR_SLOTS.map((_, i) => theme.colors[i] ?? derived[i] ?? '');
}

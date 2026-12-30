import { deriveThemeColors } from './derive-theme-colors';
import { THEME_COLOR_SLOTS } from '@dockflow/plugin-slide/functions/slide-design';
import type { SlideTheme } from '@dockflow/plugin-slide/functions/slide-model';

export function themeColors(theme: SlideTheme): string[] {
  const derived = deriveThemeColors(theme);
  return THEME_COLOR_SLOTS.map((_, i) => theme.colors[i] ?? derived[i] ?? '');
}

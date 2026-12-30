import { THEME_COLOR_SLOTS } from '@dockflow/plugin-slide/functions/slide-design';
import type { SlideTheme } from '@dockflow/plugin-slide/functions/slide-model';
import { themeColors } from './theme-colors';

/** Set the 12 slots; text/background/accent mirror dk1/lt1/accent1. */
export function withThemeColors(theme: SlideTheme, colors: string[]): SlideTheme {
  const slots = THEME_COLOR_SLOTS.map((_, i) => colors[i] ?? themeColors(theme)[i] ?? '');
  return {
    ...theme,
    colors: slots,
    text: slots[0] ?? '',
    background: slots[1] ?? '',
    accent: slots[4] ?? '',
  };
}

import { mixColors } from '@dockflow/lib/color/mix-colors';
import { rotateHue } from '@dockflow/lib/slide/rotate-hue';
import type { SlideTheme } from '@dockflow/lib/slide/slide-model';

/** 12 theme colours derived from a theme's text/background/accent. */
export function deriveThemeColors(theme: SlideTheme): string[] {
  return [
    theme.text,
    theme.background,
    mixColors(theme.text, theme.accent, 0.35),
    mixColors(theme.background, theme.accent, 0.18),
    theme.accent,
    rotateHue(theme.accent, 40),
    rotateHue(theme.accent, 90),
    rotateHue(theme.accent, 150),
    rotateHue(theme.accent, 210),
    rotateHue(theme.accent, 280),
    theme.accent,
    mixColors(theme.accent, theme.text, 0.4),
  ];
}

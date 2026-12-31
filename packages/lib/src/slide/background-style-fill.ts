import {
  type SlideBackgroundFill,
  type SlideTheme,
  slideBackgroundFillSchema,
} from '@dockflow/lib/slide/slide-model';
import { themeColors } from '@dockflow/lib/slide/theme-colors';

export function backgroundStyleFill(theme: SlideTheme, styleId: string): SlideBackgroundFill {
  const colors = themeColors(theme);
  const base = slideBackgroundFillSchema.parse({});
  switch (styleId) {
    case 'light-2':
      return { ...base, kind: 'solid', color: colors[3] ?? '' };
    case 'dark-1':
      return { ...base, kind: 'solid', color: colors[0] ?? '' };
    case 'dark-2':
      return { ...base, kind: 'solid', color: colors[2] ?? '' };
    case 'accent-1':
      return { ...base, kind: 'solid', color: colors[4] ?? '' };
    case 'accent-gradient':
      return {
        ...base,
        kind: 'gradient',
        color: colors[4] ?? '',
        gradientStops: [
          { color: colors[4] ?? '', position: 0 },
          { color: colors[1] ?? '', position: 1 },
        ],
        gradientAngle: 135,
      };
    case 'accent-pattern':
      return {
        ...base,
        kind: 'pattern',
        color: colors[1] ?? '',
        pattern: 'dots',
        patternForeground: colors[4] ?? '',
        patternBackground: colors[1] ?? '',
      };
    default:
      return { ...base, kind: 'solid', color: colors[1] ?? '' };
  }
}

import { backgroundStyleFill } from '../background-style-fill';
import type { SlideTheme } from '../slide-model';
import { themeColors } from '../theme-colors';

/** Background styles 1-12 mapped to theme colours (PowerPoint order). */
export function backgroundStyle12(theme: SlideTheme, style: number) {
  const colors = themeColors(theme);
  const base = backgroundStyleFill(theme, 'light-1');
  const solid = (color: string) => ({ ...base, kind: 'solid' as const, color });
  switch (Math.min(12, Math.max(1, Math.round(style)))) {
    case 2:
      return solid(colors[3] ?? '');
    case 3:
      return solid(colors[2] ?? '');
    case 4:
      return solid(colors[0] ?? '');
    case 5:
      return solid(colors[4] ?? '');
    case 6:
      return solid(colors[5] ?? '');
    case 7:
      return solid(colors[6] ?? '');
    case 8:
      return solid(colors[7] ?? '');
    case 9:
      return {
        ...base,
        kind: 'gradient' as const,
        color: colors[4] ?? '',
        gradientStops: [
          { color: colors[4] ?? '', position: 0 },
          { color: colors[1] ?? '', position: 1 },
        ],
        gradientAngle: 135,
      };
    case 10:
      return {
        ...base,
        kind: 'gradient' as const,
        color: colors[0] ?? '',
        gradientStops: [
          { color: colors[0] ?? '', position: 0 },
          { color: colors[2] ?? '', position: 1 },
        ],
        gradientAngle: 135,
      };
    case 11:
      return {
        ...base,
        kind: 'pattern' as const,
        color: colors[1] ?? '',
        pattern: 'dots',
        patternForeground: colors[4] ?? '',
        patternBackground: colors[1] ?? '',
      };
    case 12:
      return {
        ...base,
        kind: 'pattern' as const,
        color: colors[0] ?? '',
        pattern: 'diagonal',
        patternForeground: colors[4] ?? '',
        patternBackground: colors[0] ?? '',
      };
    default:
      return solid(colors[1] ?? '');
  }
}

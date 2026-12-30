import type { SlideTheme } from '../slide-model';

export function bodyLevelStyles(theme: SlideTheme) {
  return Array.from({ length: 9 }, (_, i) => ({
    fontFamily: theme.bodyFont,
    fontSize: Math.max(14, 32 - i * 2),
    color: theme.text,
    bold: false,
    italic: false,
    listType: 'bullet' as const,
    bulletChar: ['•', '–', '•', '–', '•', '–', '•', '–', '•'][i],
  }));
}

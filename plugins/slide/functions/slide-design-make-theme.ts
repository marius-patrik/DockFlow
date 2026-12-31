import { type SlideTheme, slideThemeSchema } from './slide-model';
import { themeColors } from './theme-colors';

export function makeTheme(partial: Partial<SlideTheme> & Pick<SlideTheme, 'name'>): SlideTheme {
  const theme = slideThemeSchema.parse(partial);
  return { ...theme, colors: themeColors(theme) };
}

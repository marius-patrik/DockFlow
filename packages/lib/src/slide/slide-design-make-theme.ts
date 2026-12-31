import { type SlideTheme, slideThemeSchema } from '@dockflow/lib/slide/slide-model';
import { themeColors } from '@dockflow/lib/slide/theme-colors';

export function makeTheme(partial: Partial<SlideTheme> & Pick<SlideTheme, 'name'>): SlideTheme {
  const theme = slideThemeSchema.parse(partial);
  return { ...theme, colors: themeColors(theme) };
}

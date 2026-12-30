import { officeTheme, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { THEME_GALLERY } from '@dockflow/plugin-sheet/functions/sheet-themes';
import { themeColorSteps } from './theme-color-steps';

export function themeInfo(workbook: SheetWorkbook) {
  const theme = workbook.theme ?? officeTheme();
  return {
    theme,
    gallery: THEME_GALLERY,
    customThemes: workbook.customThemes ?? [],
    colorSteps: themeColorSteps(theme),
    summary: `${theme.name} · ${theme.majorFont} / ${theme.minorFont} · ${theme.effects}`,
  };
}

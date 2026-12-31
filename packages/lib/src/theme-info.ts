import { officeTheme, type SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { THEME_GALLERY } from '@dockflow/lib/sheet/sheet-themes';
import { themeColorSteps } from '@dockflow/lib/theme-color-steps';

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

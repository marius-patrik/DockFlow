import type { SheetTheme, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { THEME_GALLERY } from '@dockflow/plugin-sheet/functions/sheet-themes';
import { applyThemeToWorkbook } from './apply-theme-to-workbook';

export function applyTheme(
  workbook: SheetWorkbook,
  input: { themeId?: string | undefined; theme?: SheetTheme | undefined },
) {
  const theme =
    input.theme ??
    THEME_GALLERY.find((entry) => entry.name === input.themeId) ??
    (workbook.customThemes ?? []).find((entry) => entry.name === input.themeId);
  if (!theme) throw new Error(`Theme not found: ${input.themeId ?? '(none)'}`);
  return applyThemeToWorkbook(workbook, theme);
}

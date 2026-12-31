import { applyThemeToWorkbook } from '@dockflow/lib/sheet/apply-theme-to-workbook';
import type { SheetTheme, SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { THEME_GALLERY } from '@dockflow/lib/sheet/sheet-themes';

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

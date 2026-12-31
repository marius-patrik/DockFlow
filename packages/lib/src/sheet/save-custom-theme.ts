import { officeTheme, type SheetTheme, type SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { THEME_GALLERY } from '@dockflow/lib/sheet/sheet-themes';

export function saveCustomTheme(workbook: SheetWorkbook, input: { name: string }) {
  const name = input.name.trim();
  if (!name) throw new Error('Theme name is required');
  if (THEME_GALLERY.some((entry) => entry.name === name))
    throw new Error(`"${name}" is a built-in theme name`);
  const clone = structuredClone(workbook);
  const saved: SheetTheme = { ...(clone.theme ?? officeTheme()), name };
  clone.customThemes = [
    ...(clone.customThemes ?? []).filter((entry) => entry.name !== name),
    saved,
  ].slice(-64);
  clone.theme = saved;
  return { workbook: clone, saved };
}

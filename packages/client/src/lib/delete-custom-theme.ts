import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function deleteCustomTheme(workbook: SheetWorkbook, input: { name: string }) {
  const clone = structuredClone(workbook);
  const before = (clone.customThemes ?? []).length;
  clone.customThemes = (clone.customThemes ?? []).filter((entry) => entry.name !== input.name);
  if (clone.customThemes.length === before)
    throw new Error(`Custom theme not found: ${input.name}`);
  return { workbook: clone };
}

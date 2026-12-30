import type { SheetWorkbook, SheetWorksheet } from '@dockflow/plugin-sheet/functions/sheet-model';

export function withSheet(
  workbook: SheetWorkbook,
  sheetId: string,
  patch: Partial<SheetWorksheet>,
): SheetWorkbook {
  const sheet = workbook.sheets[sheetId];
  if (!sheet) return workbook;
  return { ...workbook, sheets: { ...workbook.sheets, [sheetId]: { ...sheet, ...patch } } };
}

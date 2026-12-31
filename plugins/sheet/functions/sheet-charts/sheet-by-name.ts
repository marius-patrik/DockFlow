import type { SheetWorkbook, SheetWorksheet } from '../sheet-model';

export function sheetByName(
  workbook: SheetWorkbook,
  sheetName?: string | undefined,
): SheetWorksheet {
  const sheet = sheetName
    ? Object.values(workbook.sheets).find((s) => s.name === sheetName)
    : workbook.sheets[workbook.sheetOrder[0] as string];
  if (!sheet) throw new Error(`Sheet not found: ${sheetName ?? '(first)'}`);
  return sheet;
}

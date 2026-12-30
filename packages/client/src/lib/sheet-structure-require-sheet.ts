import type { SheetWorkbook, SheetWorksheet } from '@dockflow/plugin-sheet/functions/sheet-model';

export function requireSheet(workbook: SheetWorkbook, sheetName: string): SheetWorksheet {
  const sheet = Object.values(workbook.sheets).find(
    (s) => s.name.toLowerCase() === sheetName.toLowerCase(),
  );
  if (!sheet) throw new Error(`Sheet not found: ${sheetName}`);
  return sheet;
}

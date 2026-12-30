import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function sheetOrThrow(workbook: SheetWorkbook, sheetId: string) {
  const sheet = workbook.sheets[sheetId];
  if (!sheet) throw new Error(`Unknown sheet ${sheetId}`);
  return sheet;
}

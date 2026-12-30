import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function eachSheet(workbook: SheetWorkbook) {
  return workbook.sheetOrder
    .map((id) => workbook.sheets[id])
    .filter((s): s is NonNullable<typeof s> => Boolean(s));
}

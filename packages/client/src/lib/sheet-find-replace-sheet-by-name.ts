import type { SheetWorkbook, SheetWorksheet } from '@dockflow/plugin-sheet/functions/sheet-model';

export function sheetByName(workbook: SheetWorkbook, name: string): SheetWorksheet | undefined {
  return workbook.sheetOrder
    .map((id) => workbook.sheets[id])
    .find((s) => s && s.name.toLowerCase() === name.toLowerCase());
}

import type { SheetCell, SheetWorksheet } from '@dockflow/plugin-sheet/functions/sheet-model';

export function setCell(
  sheet: SheetWorksheet,
  row: number,
  column: number,
  cell: SheetCell | undefined,
) {
  if (cell === undefined) {
    const rowData = sheet.cellData[String(row)];
    if (rowData) {
      delete rowData[String(column)];
      if (Object.keys(rowData).length === 0) delete sheet.cellData[String(row)];
    }
    return;
  }
  sheet.cellData[String(row)] ??= {};
  (sheet.cellData[String(row)] as Record<string, SheetCell>)[String(column)] = cell;
}

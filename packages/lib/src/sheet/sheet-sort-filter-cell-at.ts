import type { SheetCell, SheetWorksheet } from '@dockflow/lib/sheet/sheet-model';

export function cellAt(sheet: SheetWorksheet, row: number, column: number): SheetCell | undefined {
  return sheet.cellData[String(row)]?.[String(column)];
}

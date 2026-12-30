import type { SheetCell, SheetWorksheet } from '../sheet-model';

export function cellAt(sheet: SheetWorksheet, row: number, col: number): SheetCell | undefined {
  return sheet.cellData[String(row)]?.[String(col)];
}

import type { SheetCell, SheetWorksheet } from '../sheet-model';

export function setCell(sheet: SheetWorksheet, row: number, col: number, cell: SheetCell): void {
  sheet.cellData[String(row)] ??= {};
  (sheet.cellData[String(row)] as Record<string, SheetCell>)[String(col)] = cell;
}

import type { SheetWorksheet } from '../sheet-model';

export function cellValue(sheet: SheetWorksheet, row: number, column: number): unknown {
  return sheet.cellData[String(row)]?.[String(column)]?.v ?? null;
}

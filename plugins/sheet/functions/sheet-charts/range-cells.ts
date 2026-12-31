import type { SheetRange } from '../sheet-a1-range';
import type { SheetWorksheet } from '../sheet-model';
import { cellValue } from './cell-value';

export function rangeCells(sheet: SheetWorksheet, range: SheetRange): unknown[][] {
  const rows: unknown[][] = [];
  for (let r = range.startRow; r <= range.endRow; r++) {
    const row: unknown[] = [];
    for (let c = range.startColumn; c <= range.endColumn; c++) row.push(cellValue(sheet, r, c));
    rows.push(row);
  }
  return rows;
}

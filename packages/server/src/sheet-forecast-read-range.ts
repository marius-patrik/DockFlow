import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { SheetCalculator } from './sheet-calc';
import type { RangeRef } from './sheet-forecast';

export function readRange(workbook: SheetWorkbook, range: RangeRef): (number | null)[] {
  const calculator = new SheetCalculator(workbook);
  const out: (number | null)[] = [];
  for (let row = range.startRow; row <= range.endRow; row++) {
    for (let col = range.startCol; col <= range.endCol; col++) {
      const value = calculator.cellValue(range.sheetId, row, col);
      out.push(typeof value === 'number' && Number.isFinite(value) ? value : null);
    }
  }
  return out;
}

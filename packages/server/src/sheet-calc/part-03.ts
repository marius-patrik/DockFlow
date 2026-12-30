/** Part 3 of 3 — split from ../sheet-calc.ts; entry re-exports all parts. */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import type { ComputedCell } from './part-01';
import { SheetCalculator } from './part-02';

export function calculateWorkbook(workbook: SheetWorkbook): ComputedCell[] {
  return new SheetCalculator(workbook).calculateAll();
}

/** Return a copy with computed values written into formula cells' `v`. */
export function withComputedValues(workbook: SheetWorkbook): SheetWorkbook {
  const calc = new SheetCalculator(workbook);
  const copy: SheetWorkbook = structuredClone(workbook);
  for (const sheetId of copy.sheetOrder) {
    const sheet = copy.sheets[sheetId];
    if (!sheet) continue;
    for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
      for (const [colKey, cell] of Object.entries(cols)) {
        if (!cell.f) continue;
        try {
          cell.v = calc.cellValue(sheetId, Number(rowKey), Number(colKey));
        } catch (error) {
          ignoreCaughtError(
            'with computed values in sheet calc',
            error,
            'formula error reads as an empty cell value',
          );
          cell.v = null;
        }
      }
    }
  }
  return copy;
}

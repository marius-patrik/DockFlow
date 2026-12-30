import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { SheetCalculator } from './sheet-calc';
import type { ParsedRef } from './sheet-what-if';
import { writeCell } from './sheet-what-if-write-cell';

/** Evaluate one cell on a workbook copy with overrides applied. */
export function evaluateWith(
  workbook: SheetWorkbook,
  overrides: { at: ParsedRef; value: number }[],
  target: ParsedRef,
): number {
  const copy = structuredClone(workbook);
  for (const override of overrides) writeCell(copy, override.at, { v: override.value });
  const value = new SheetCalculator(copy).cellValue(target.sheetId, target.row, target.col);
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${target.sheetName}!${target.ref} did not evaluate to a number`);
  }
  return value;
}

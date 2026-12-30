import { columnLetters } from '@dockflow/plugin-sheet/functions/sheet-model';
import type { CellValue, SheetCalculator } from './sheet-calc';

export function cellsIn(
  calc: SheetCalculator,
  sheetId: string,
  range: { startRow: number; startColumn: number; endRow: number; endColumn: number },
) {
  const out: { row: number; col: number; ref: string; value: CellValue }[] = [];
  for (let r = range.startRow; r <= range.endRow; r++)
    for (let c = range.startColumn; c <= range.endColumn; c++)
      out.push({
        row: r,
        col: c,
        ref: `${columnLetters(c)}${r + 1}`,
        value: calc.cellValue(sheetId, r, c),
      });
  return out;
}

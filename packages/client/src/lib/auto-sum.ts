import type { SheetRange } from '@dockflow/plugin-sheet/functions/sheet-a1-range';
import { type SheetAutoSumFunction } from '@dockflow/plugin-sheet/functions/sheet-clipboard';
import { cellAt } from './sheet-clipboard-cell-at';
import { clone } from './sheet-clipboard-clone';
import { pickSheet } from './sheet-clipboard-pick-sheet';
import { requireRange } from './sheet-clipboard-require-range';
import { setCell } from './sheet-clipboard-set-cell';
import { columnLetters, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function autoSum(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    target: string;
    fn?: SheetAutoSumFunction | undefined;
  },
): { workbook: SheetWorkbook; formula: string; range: string } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const target = requireRange(options.target);
  const row = target.startRow;
  const column = target.startColumn;
  const isNumber = (r: number, c: number) => typeof cellAt(sheet, r, c)?.v === 'number';

  let start = row - 1;
  while (start >= 0 && isNumber(start, column)) start -= 1;
  let range: SheetRange | undefined;
  if (start < row - 1) {
    range = { startRow: start + 1, endRow: row - 1, startColumn: column, endColumn: column };
  } else {
    let left = column - 1;
    while (left >= 0 && isNumber(row, left)) left -= 1;
    if (left < column - 1) {
      range = { startRow: row, endRow: row, startColumn: left + 1, endColumn: column - 1 };
    }
  }
  if (!range) throw new Error('AutoSum found no numbers above or to the left');
  const ref = `${columnLetters(range.startColumn)}${range.startRow + 1}:${columnLetters(range.endColumn)}${range.endRow + 1}`;
  const formula = `=${options.fn ?? 'SUM'}(${ref})`;
  const existing = cellAt(sheet, row, column);
  setCell(sheet, row, column, { ...existing, f: formula });
  return { workbook: next, formula, range: ref };
}

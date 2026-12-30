import type { SheetFillDirection } from '@dockflow/plugin-sheet/functions/sheet-clipboard';
import { cellAt } from './sheet-clipboard-cell-at';
import { clone } from './sheet-clipboard-clone';
import { isBlank } from './sheet-clipboard-is-blank';
import { pickSheet } from './sheet-clipboard-pick-sheet';
import { requireRange } from './sheet-clipboard-require-range';
import { setCell } from './sheet-clipboard-set-cell';
import { type SheetCell, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { shiftFormula } from './shift-formula';

export function fillRange(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; direction: SheetFillDirection },
): { workbook: SheetWorkbook; filled: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const range = requireRange(options.range);
  let filled = 0;
  const copy = (fromRow: number, fromColumn: number, toRow: number, toColumn: number) => {
    const src = cellAt(sheet, fromRow, fromColumn);
    if (isBlank(src)) {
      setCell(sheet, toRow, toColumn, undefined);
      return;
    }
    const cell = structuredClone(src as SheetCell);
    if (cell.f) cell.f = shiftFormula(cell.f, toRow - fromRow, toColumn - fromColumn);
    setCell(sheet, toRow, toColumn, cell);
    filled += 1;
  };
  if (options.direction === 'down' || options.direction === 'up') {
    const sourceRow = options.direction === 'down' ? range.startRow : range.endRow;
    for (let row = range.startRow; row <= range.endRow; row++) {
      if (row === sourceRow) continue;
      for (let column = range.startColumn; column <= range.endColumn; column++) {
        copy(sourceRow, column, row, column);
      }
    }
  } else {
    const sourceColumn = options.direction === 'right' ? range.startColumn : range.endColumn;
    for (let column = range.startColumn; column <= range.endColumn; column++) {
      if (column === sourceColumn) continue;
      for (let row = range.startRow; row <= range.endRow; row++) {
        copy(row, sourceColumn, row, column);
      }
    }
  }
  return { workbook: next, filled };
}

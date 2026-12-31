import { columnLetters, type SheetTableColumn, type SheetWorkbook } from '../sheet-model';
import { cellAt } from './cell-at';
import { clone } from './clone';
import { columnIndexOf } from './column-index-of';
import { findTable } from './find-table';
import type { TableInfo } from './part-01';
import { refresh } from './refresh';
import { setCell } from './set-cell';

export function setCalculatedColumn(
  workbook: SheetWorkbook,
  options: { tableName: string; column: string | number; formula: string },
): { workbook: SheetWorkbook; table: TableInfo; filled: number; exceptions: string[] } {
  const next = clone(workbook);
  const { sheet, table } = findTable(next, options.tableName);
  const index = columnIndexOf(table, options.column);
  const column = table.columns[index] as SheetTableColumn;
  const formula = options.formula.startsWith('=') ? options.formula : `=${options.formula}`;
  const col = table.range.startColumn + index;
  const dataStart = table.range.startRow + (table.headerRow ? 1 : 0);
  const dataEnd = table.range.endRow - (table.totalRow ? 1 : 0);
  const exceptions: string[] = [];
  let filled = 0;
  for (let row = dataStart; row <= dataEnd; row++) {
    const existing = cellAt(sheet, row, col);
    const differs =
      existing &&
      ((existing.f && existing.f !== formula) ||
        (!existing.f && existing.v !== null && existing.v !== undefined && existing.v !== ''));
    if (differs) exceptions.push(`${columnLetters(col)}${row + 1}`);
    setCell(sheet, row, col, { ...existing, v: undefined, f: formula });
    filled++;
  }
  column.calculatedFormula = formula;
  const refreshed = refresh(next, table.name);
  return { ...refreshed, filled, exceptions };
}

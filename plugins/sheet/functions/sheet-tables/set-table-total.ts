import type { SheetTableColumn, SheetWorkbook } from '../sheet-model';
import { clone } from './clone';
import { columnIndexOf } from './column-index-of';
import { findTable } from './find-table';
import type { TableInfo, TableTotalFunction } from './part-01';
import { refresh } from './refresh';
import { setTableOptions } from './set-table-options';
import { writeTotals } from './write-totals';

export function setTableTotal(
  workbook: SheetWorkbook,
  options: {
    tableName: string;
    column: string | number;
    totalFunction?: TableTotalFunction | undefined;
    label?: string | undefined;
    formula?: string | undefined;
  },
): { workbook: SheetWorkbook; table: TableInfo } {
  let next = clone(workbook);
  let found = findTable(next, options.tableName);
  if (!found.table.totalRow) {
    const enabled = setTableOptions(next, { tableName: options.tableName, totalRow: true });
    next = enabled.workbook;
    found = findTable(next, options.tableName);
  }
  const index = columnIndexOf(found.table, options.column);
  const column = found.table.columns[index] as SheetTableColumn;
  if (options.label !== undefined) {
    column.totalLabel = options.label;
    delete column.totalFunction;
    delete column.totalFormula;
  } else {
    delete column.totalLabel;
    column.totalFunction = options.totalFunction ?? 'sum';
    if (column.totalFunction === 'custom') {
      if (!options.formula) throw new Error('Custom total needs a formula');
      column.totalFormula = options.formula;
    } else {
      delete column.totalFormula;
    }
  }
  writeTotals(found.sheet, found.table);
  return refresh(next, found.table.name);
}

import { omitUndefined, type PartialUndefined } from '@dockflow/lib/omit-undefined';
import { deleteRows } from '../delete-rows';
import { insertRows } from '../insert-rows';
import { columnLetters, type SheetTable, type SheetWorkbook } from '../sheet-model';
import { clone } from './clone';
import { findTable } from './find-table';
import type { TableInfo } from './part-01';
import { refresh } from './refresh';
import { writeTotals } from './write-totals';

export function setTableOptions(
  workbook: SheetWorkbook,
  options: {
    tableName: string;
    styleId?: string | undefined;
    headerRow?: boolean | undefined;
    totalRow?: boolean | undefined;
    options?: PartialUndefined<SheetTable['options']> | undefined;
  },
): { workbook: SheetWorkbook; table: TableInfo } {
  let next = clone(workbook);
  let found = findTable(next, options.tableName);
  if (options.totalRow !== undefined && options.totalRow !== found.table.totalRow) {
    if (options.totalRow) {
      const at = found.table.range.endRow + 1;
      const inserted = insertRows(next, {
        sheetName: found.sheet.name,
        range: `${columnLetters(found.table.range.startColumn)}${at + 1}`,
      });
      next = inserted.workbook;
      found = findTable(next, options.tableName);
      found.table.range.endRow += 1;
      found.table.totalRow = true;
      if (!found.table.columns.some((c) => c.totalFunction || c.totalLabel !== undefined)) {
        const first = found.table.columns[0];
        if (first) first.totalLabel = 'Total';
        const last = found.table.columns[found.table.columns.length - 1];
        if (last && last !== first) last.totalFunction = 'sum';
      }
    } else {
      const at = found.table.range.endRow;
      found.table.totalRow = false;
      const deleted = deleteRows(next, {
        sheetName: found.sheet.name,
        range: `${columnLetters(found.table.range.startColumn)}${at + 1}`,
      });
      next = deleted.workbook;
      found = findTable(next, options.tableName);
      found.table.totalRow = false;
    }
  }
  if (options.headerRow !== undefined) found.table.headerRow = options.headerRow;
  if (options.styleId) found.table.styleId = options.styleId;
  if (options.options)
    found.table.options = { ...found.table.options, ...omitUndefined(options.options) };
  writeTotals(found.sheet, found.table);
  return refresh(next, found.table.name);
}

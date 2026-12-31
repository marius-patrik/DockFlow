import type { SheetWorkbook } from '../sheet-model';
import { clone } from './clone';
import { escapeRegExp } from './escape-reg-exp';
import { findTable } from './find-table';
import type { TableInfo } from './part-01';
import { tableInfo } from './table-info';
import { validateTableName } from './validate-table-name';

export function renameTable(
  workbook: SheetWorkbook,
  options: { tableName: string; newName: string },
): { workbook: SheetWorkbook; table: TableInfo } {
  const next = clone(workbook);
  const { sheet, table } = findTable(next, options.tableName);
  const oldName = table.name;
  table.name = validateTableName(next, options.newName, table.id);
  const pattern = new RegExp(`(^|[^A-Za-z0-9_.])${escapeRegExp(oldName)}(?=\\[)`, 'gi');
  for (const anySheet of Object.values(next.sheets)) {
    for (const cols of Object.values(anySheet.cellData)) {
      for (const cell of Object.values(cols)) {
        if (cell.f) cell.f = cell.f.replace(pattern, `$1${table.name}`);
      }
    }
  }
  for (const column of table.columns) {
    if (column.totalFormula) {
      column.totalFormula = column.totalFormula.replace(pattern, `$1${table.name}`);
    }
    if (column.calculatedFormula) {
      column.calculatedFormula = column.calculatedFormula.replace(pattern, `$1${table.name}`);
    }
  }
  return { workbook: next, table: tableInfo(sheet, table) };
}

import type { SheetWorkbook } from '../sheet-model';
import { allTables } from './all-tables';
import type { TableInfo } from './part-01';
import { tableInfo } from './table-info';

export function listTables(workbook: SheetWorkbook): { tables: TableInfo[] } {
  return { tables: allTables(workbook).map(({ sheet, table }) => tableInfo(sheet, table)) };
}

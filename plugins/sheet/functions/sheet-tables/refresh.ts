import type { SheetWorkbook } from '../sheet-model';
import { findTable } from './find-table';
import type { TableInfo } from './part-01';
import { restyle } from './restyle';
import { tableInfo } from './table-info';

export function refresh(
  workbook: SheetWorkbook,
  tableName: string,
): { workbook: SheetWorkbook; table: TableInfo } {
  const { sheet, table } = findTable(workbook, tableName);
  const styled = restyle(workbook, sheet, table);
  const found = findTable(styled, tableName);
  return { workbook: styled, table: tableInfo(found.sheet, found.table) };
}

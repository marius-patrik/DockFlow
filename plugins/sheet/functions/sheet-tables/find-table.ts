import type { SheetTable, SheetWorkbook, SheetWorksheet } from '../sheet-model';
import { allTables } from './all-tables';
import { sameName } from './same-name';

export function findTable(
  workbook: SheetWorkbook,
  tableName: string,
): { sheet: SheetWorksheet; table: SheetTable } {
  const found = allTables(workbook).find(({ table }) => sameName(table.name, tableName));
  if (!found) throw new Error(`Table not found: ${tableName}`);
  return found;
}

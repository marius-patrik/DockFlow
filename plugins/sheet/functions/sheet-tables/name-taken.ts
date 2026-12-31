import type { SheetWorkbook } from '../sheet-model';
import { allTables } from './all-tables';
import { sameName } from './same-name';

export function nameTaken(workbook: SheetWorkbook, name: string, exceptTableId?: string): boolean {
  return (
    allTables(workbook).some(
      ({ table }) => table.id !== exceptTableId && sameName(table.name, name),
    ) || workbook.definedNames.some((d) => sameName(d.name, name))
  );
}

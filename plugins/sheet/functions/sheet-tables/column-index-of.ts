import type { SheetTable } from '../sheet-model';
import { sameName } from './same-name';

export function columnIndexOf(table: SheetTable, column: string | number): number {
  const index =
    typeof column === 'number' ? column : table.columns.findIndex((c) => sameName(c.name, column));
  if (index < 0 || index >= table.columns.length) {
    throw new Error(`Table column not found: ${column}`);
  }
  return index;
}

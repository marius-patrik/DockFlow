import { INTERNAL_TABLES } from './internal-tables';

export function isInternalTable(table: string): boolean {
  return INTERNAL_TABLES.has(table.toLowerCase());
}

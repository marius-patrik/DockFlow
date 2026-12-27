import { badRequest } from './bad-request';
import type { ColumnMeta } from './driver-types';

export function pkNames(columns: ColumnMeta[], pk: Record<string, unknown>): string[] {
  const pkColumns = columns.filter((column) => column.primaryKey).map((column) => column.name);
  if (pkColumns.length === 0) {
    throw badRequest('Table has no primary key; use the SQL tab to modify rows');
  }
  const provided = Object.keys(pk).sort();
  if (JSON.stringify(provided) !== JSON.stringify([...pkColumns].sort())) {
    throw badRequest(`Primary key must be exactly: ${pkColumns.join(', ')}`);
  }
  return pkColumns;
}

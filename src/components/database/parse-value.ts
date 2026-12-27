import type { ColumnMeta } from './database-types';

/** Parse a text draft back into a typed value for the column. */
export function parseValue(column: ColumnMeta, draft: string, isNull: boolean): unknown {
  if (isNull) return null;
  const type = column.type.toLowerCase();
  if (type.includes('bool')) return draft === 'true';
  if (type.includes('int') || type.includes('numeric') || type.includes('double')) {
    const parsed = Number(draft);
    return Number.isNaN(parsed) ? draft : parsed;
  }
  if (type.includes('json')) {
    try {
      return JSON.parse(draft);
    } catch {
      return draft;
    }
  }
  return draft;
}

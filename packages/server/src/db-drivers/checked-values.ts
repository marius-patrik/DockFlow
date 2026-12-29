import { badRequest } from './bad-request';
import type { ColumnMeta } from './driver-types';

export function checkedValues(
  columns: ColumnMeta[],
  values: Record<string, unknown>,
): { names: string[]; params: unknown[] } {
  const known = new Set(columns.map((column) => column.name));
  const names = Object.keys(values);
  for (const name of names) {
    if (!known.has(name)) throw badRequest(`Unknown column "${name}"`);
  }
  return {
    names,
    params: names.map((name) => {
      const value = values[name];
      return value !== null && typeof value === 'object' ? JSON.stringify(value) : value;
    }),
  };
}

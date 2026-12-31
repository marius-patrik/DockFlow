import { DERIVED_COLUMNS, SECRET_COLUMN_RE } from './workspace-data';

/** Drop secret-bearing and derived columns from one exported row. */
export function redactExportRow(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    if (SECRET_COLUMN_RE.test(key) || DERIVED_COLUMNS.has(key)) continue;
    out[key] = value;
  }
  return out;
}

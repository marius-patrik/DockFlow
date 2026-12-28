import { csvCell } from './format-row-copy';

/** Download formats for a database grid page (UX checklist §20 Database). */
export type RowsExportFormat = 'csv' | 'json';

/**
 * Format the visible grid page for download: CSV with one header row and
 * RFC-style quoting (null is the empty field), JSON as an array projected
 * to the visible columns so hidden keys never leak into the file.
 */
export function formatRowsExport(
  columns: readonly string[],
  rows: readonly Record<string, unknown>[],
  format: RowsExportFormat,
): string {
  if (format === 'json') {
    return JSON.stringify(
      rows.map((row) => Object.fromEntries(columns.map((column) => [column, row[column]]))),
      null,
      2,
    );
  }
  return [
    columns.map((column) => csvCell(column)).join(','),
    ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(',')),
  ].join('\r\n');
}

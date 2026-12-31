import type { RowsExportFormat } from './format-rows-export';

/** Safe download name for a whole-table export: table, `-all`, extension. */
export function wholeTableExportFileName(table: string, format: RowsExportFormat): string {
  const safe = table.replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '') || 'table';
  return `${safe}-all.${format}`;
}

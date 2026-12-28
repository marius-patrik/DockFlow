import type { RowsExportFormat } from './format-rows-export';

/** Safe download name for a grid-page export: table, page, extension. */
export function rowsExportFileName(table: string, page: number, format: RowsExportFormat): string {
  const safe = table.replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '') || 'table';
  return `${safe}-page-${page + 1}.${format}`;
}

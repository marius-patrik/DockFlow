import type { RowsExportFormat } from './format-rows-export';

/**
 * Safe download name for a grid export: table, page (or `all` for the
 * whole filtered table at page -1), extension.
 */
export function rowsExportFileName(table: string, page: number, format: RowsExportFormat): string {
  const safe = table.replace(/[^\p{L}\p{N}._-]+/gu, '-').replace(/^-+|-+$/g, '') || 'table';
  return page < 0 ? `${safe}-all.${format}` : `${safe}-page-${page + 1}.${format}`;
}

/** Clipboard formats for one database grid row (UX checklist §20 Database). */
export type RowCopyFormat = 'tsv' | 'csv' | 'json' | 'markdown';

/** Every row copy format, in menu order. */
export const ROW_COPY_FORMATS: readonly RowCopyFormat[] = ['tsv', 'csv', 'json', 'markdown'];

function cellText(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

/** One CSV field: null empty, quotes/commas/newlines quoted. */
export function csvCell(value: unknown): string {
  // CSV export convention: null is the empty field, so a pasted sheet
  // keeps it distinct from the literal text NULL.
  const text = value === null || value === undefined ? '' : cellText(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function markdownCell(text: string): string {
  return text.replace(/\|/g, '\\|').replace(/\r\n|\r|\n/g, '<br>');
}

/**
 * Format one grid row for the clipboard in the requested shape: TSV for
 * spreadsheets, CSV and Markdown with a header row for documents and
 * issues, JSON with values untouched. Column order follows the grid;
 * keys outside the visible columns never leak into TSV/CSV/Markdown.
 */
export function formatRowCopy(
  columns: readonly string[],
  row: Record<string, unknown>,
  format: RowCopyFormat,
): string {
  if (format === 'json') return JSON.stringify(row, null, 2);
  if (format === 'tsv') return columns.map((column) => cellText(row[column])).join('\t');
  if (format === 'csv') {
    return [
      columns.map((column) => csvCell(column)).join(','),
      columns.map((column) => csvCell(row[column])).join(','),
    ].join('\r\n');
  }
  return [
    `| ${columns.map(markdownCell).join(' | ')} |`,
    `| ${columns.map(() => '---').join(' | ')} |`,
    `| ${columns.map((column) => markdownCell(cellText(row[column]))).join(' | ')} |`,
  ].join('\n');
}

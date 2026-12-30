import { cellText } from './format-row-copy-cell-text';

/** One CSV field: null empty, quotes/commas/newlines quoted. */
export function csvCell(value: unknown): string {
  // CSV export convention: null is the empty field, so a pasted sheet
  // keeps it distinct from the literal text NULL.
  const text = value === null || value === undefined ? '' : cellText(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Document §8 Mailings: recipient-list export (save the address list).
 * Pure and junk-tolerant. Word keeps a typed/edited recipient list as a
 * data-source file the next merge can reopen; this engine serialises a
 * recipient table back to that file — CSV/TSV/semicolon text with a
 * header row that `parseRecipientText` reads back (quoting, embedded
 * delimiters/quotes/newlines, diacritics; cell padding is trimmed on
 * reopen, as it is for any imported list). Writing the file
 * stays with the caller; the result carries the text plus the file
 * extension and MIME type to save it under.
 *
 * Fail-closed: a table with no fields, duplicate field names (after
 * trimming), an unknown delimiter, or an included-column name that
 * collides with a field is refused by name in `issues` with empty
 * text, never silently mangled. Spreadsheet formula injection is
 * guarded by default: a cell whose first non-space character is one of
 * `= + - @` (or a leading tab/CR) is prefixed with an apostrophe so
 * Excel/Sheets show it as text, and every guarded cell is counted and
 * reported; pass `formulaGuard: false` for an exact round-trip.
 * Excluded recipients are omitted unless `includeExcluded` is set, and
 * the include/exclude choice itself is only preserved when
 * `includedColumn` names a column to write it into (Yes/No).
 */

import { normalizeRecipientTable, type RecipientTable } from './mailings';

export type RecipientExportDelimiter = ',' | ';' | '\t';

export const RECIPIENT_EXPORT_DELIMITERS: readonly RecipientExportDelimiter[] = [',', ';', '\t'];

export interface RecipientExportOptions {
  /** Field separator. Default ',' (CSV). '\t' gives TSV, ';' the EU-Excel CSV dialect. */
  delimiter?: RecipientExportDelimiter;
  /** Write excluded recipients too. Default false (only the merged set is saved). */
  includeExcluded?: boolean;
  /**
   * Column name to record each row's include/exclude choice as Yes/No,
   * so a reopened list keeps it. Default: not written.
   */
  includedColumn?: string;
  /** Prefix formula-looking cells with an apostrophe. Default true. */
  formulaGuard?: boolean;
  /** Quote every cell, not only cells that need it. Default false. */
  quoteAll?: boolean;
  /** Row separator. Default '\r\n' (RFC 4180 / Excel); '\n' for Unix text. */
  lineEnding?: '\r\n' | '\n';
}

export interface RecipientExportIssue {
  code:
    | 'no-fields'
    | 'duplicate-field'
    | 'unknown-delimiter'
    | 'included-column-collision'
    | 'formula-guarded'
    | 'empty-record'
    | 'excluded-omitted';
  /** Recipient index the issue belongs to, when record-specific. */
  index?: number;
  /** Field the issue belongs to, when field-specific. */
  field?: string;
  detail: string;
}

export interface RecipientExportResult {
  /** True when `text` is a usable data-source file. */
  ok: boolean;
  text: string;
  /** 'csv' for comma/semicolon, 'tsv' for tab. */
  extension: 'csv' | 'tsv';
  mimeType: 'text/csv' | 'text/tab-separated-values';
  delimiter: RecipientExportDelimiter;
  /** Header names written, in order (including the included column). */
  columns: string[];
  /** Recipient rows written (header not counted). */
  rows: number;
  /** Cells prefixed by the formula guard. */
  guardedCells: number;
  issues: RecipientExportIssue[];
}

const FORMULA_LEAD = /^[\t\r ]*[=+\-@]/;

function escapeCell(value: string, delimiter: string, quoteAll: boolean): string {
  const needsQuote =
    quoteAll ||
    value.includes(delimiter) ||
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r') ||
    value !== value.trim();
  return needsQuote ? `"${value.replace(/"/g, '""')}"` : value;
}

export function exportRecipientList(
  table: RecipientTable,
  options: RecipientExportOptions = {},
): RecipientExportResult {
  const delimiter = options.delimiter ?? ',';
  const base: RecipientExportResult = {
    ok: false,
    text: '',
    extension: delimiter === '\t' ? 'tsv' : 'csv',
    mimeType: delimiter === '\t' ? 'text/tab-separated-values' : 'text/csv',
    delimiter,
    columns: [],
    rows: 0,
    guardedCells: 0,
    issues: [],
  };
  if (!RECIPIENT_EXPORT_DELIMITERS.includes(delimiter)) {
    base.issues.push({
      code: 'unknown-delimiter',
      detail: `Delimiter ${JSON.stringify(delimiter)} is not one of comma, semicolon, tab.`,
    });
    return base;
  }

  const normalized = normalizeRecipientTable(table);
  // normalizeRecipientTable dedupes exact names; names that only differ
  // by surrounding space would still collide in the reopened list.
  const rawFields = Array.isArray(table?.fields) ? table.fields : [];
  const seen = new Set<string>();
  for (const field of rawFields) {
    if (typeof field !== 'string' || !field.trim()) continue;
    const key = field.trim().toLowerCase();
    if (seen.has(key)) {
      base.issues.push({
        code: 'duplicate-field',
        field: field.trim(),
        detail: `Field "${field.trim()}" appears more than once; rename one before exporting.`,
      });
    }
    seen.add(key);
  }
  if (base.issues.length) return base;
  if (!normalized.fields.length) {
    base.issues.push({ code: 'no-fields', detail: 'Recipient list has no fields to export.' });
    return base;
  }

  const includedColumn = options.includedColumn?.trim();
  if (
    includedColumn &&
    normalized.fields.some((f) => f.trim().toLowerCase() === includedColumn.toLowerCase())
  ) {
    base.issues.push({
      code: 'included-column-collision',
      field: includedColumn,
      detail: `Included column "${includedColumn}" already exists as a recipient field.`,
    });
    return base;
  }

  const quoteAll = options.quoteAll === true;
  const formulaGuard = options.formulaGuard !== false;
  const lineEnding = options.lineEnding === '\n' ? '\n' : '\r\n';
  const columns = includedColumn ? [...normalized.fields, includedColumn] : [...normalized.fields];
  const lines = [columns.map((c) => escapeCell(c, delimiter, quoteAll)).join(delimiter)];
  let guardedCells = 0;
  let omitted = 0;

  normalized.records.forEach((record, index) => {
    const included = normalized.included[index] !== false;
    if (!included && options.includeExcluded !== true) {
      omitted++;
      return;
    }
    const cells = normalized.fields.map((field) => {
      let value = record[field] ?? '';
      if (formulaGuard && FORMULA_LEAD.test(value)) {
        value = `'${value}`;
        guardedCells++;
        base.issues.push({
          code: 'formula-guarded',
          index,
          field,
          detail: `Cell ${field} of recipient ${index + 1} looked like a spreadsheet formula and was prefixed with an apostrophe.`,
        });
      }
      return escapeCell(value, delimiter, quoteAll);
    });
    if (!includedColumn && normalized.fields.every((field) => !(record[field] ?? '').trim())) {
      base.issues.push({
        code: 'empty-record',
        index,
        detail: `Recipient ${index + 1} is entirely empty; a reopened list drops blank rows, so add an included column or fill a field to keep it.`,
      });
    }
    if (includedColumn) cells.push(included ? 'Yes' : 'No');
    lines.push(cells.join(delimiter));
  });

  if (omitted) {
    base.issues.push({
      code: 'excluded-omitted',
      detail: `${omitted} excluded recipient${omitted === 1 ? '' : 's'} omitted; pass includeExcluded to save the whole list.`,
    });
  }

  return {
    ...base,
    ok: true,
    text: `${lines.join(lineEnding)}${lineEnding}`,
    columns,
    rows: lines.length - 1,
    guardedCells,
  };
}

export function mailingsExportCatalogue() {
  return {
    delimiters: [...RECIPIENT_EXPORT_DELIMITERS],
    extensions: { ',': 'csv', ';': 'csv', '\t': 'tsv' } as const,
    defaults: { delimiter: ',', formulaGuard: true, includeExcluded: false, lineEnding: '\r\n' },
  };
}

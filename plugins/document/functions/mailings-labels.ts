/**
 * Document §8 Mailings — Update Labels engine.
 * Pure functions over a label sheet's cell templates: the source
 * label (first cell, or a chosen one) propagates to every other
 * label, each prefixed with the Next Record rule so the merge
 * advances one recipient per label. Rendering walks the sheet
 * row-major honouring those markers. Panel wiring remains
 * separate checklist work.
 */
import { matchFields, normalizeRecipientTable, type RecipientTable, renderMerge } from './mailings';

/** Next Record rule marker written into every propagated label. */
export const NEXT_RECORD = '{{NextRecord}}';

const NEXT_RECORD_PREFIX = /^\s*(?:\{\{\s*NextRecord\s*\}\}|«\s*Next Record\s*»)/;
const MAX_ROWS = 100;
const MAX_COLUMNS = 100;

/** Junk-tolerant rectangular grid of cell template strings. */
function normalizeCells(value: unknown): string[][] {
  const rows = (Array.isArray(value) ? value : []).slice(0, MAX_ROWS);
  const width = Math.min(
    MAX_COLUMNS,
    rows.reduce((max, row) => Math.max(max, Array.isArray(row) ? row.length : 0), 0),
  );
  return rows.map((row) =>
    Array.from({ length: width }, (_, column) => {
      const cell = Array.isArray(row) ? row[column] : undefined;
      return typeof cell === 'string' ? cell : '';
    }),
  );
}

export interface LabelUpdateResult {
  cells: string[][];
  /** Source template with any Next Record marker stripped. */
  source: string;
  /** Cells whose text changed. */
  updated: number;
  /** Cells already carrying the propagated template (source included). */
  unchanged: number;
}

/**
 * Update Labels: copy the source label's template into every other
 * label, prefixed with `{{NextRecord}}`. An empty source clears the
 * sheet. Idempotent: updating an updated sheet changes nothing.
 */
export function updateLabels(
  value: unknown,
  options: { sourceIndex?: number } = {},
): LabelUpdateResult {
  const cells = normalizeCells(value);
  const flat = cells.flat();
  const sourceIndex =
    options.sourceIndex !== undefined &&
    Number.isInteger(options.sourceIndex) &&
    options.sourceIndex >= 0 &&
    options.sourceIndex < flat.length
      ? options.sourceIndex
      : 0;
  const source = (flat[sourceIndex] ?? '').replace(NEXT_RECORD_PREFIX, '');
  const propagated = source ? `${NEXT_RECORD}${source}` : '';
  let updated = 0;
  let unchanged = 0;
  const next = cells.map((row, r) =>
    row.map((cell, c) => {
      const target = r * row.length + c === sourceIndex ? source : propagated;
      if (cell === target) unchanged++;
      else updated++;
      return target;
    }),
  );
  return { cells: next, source, updated, unchanged };
}

export interface LabelSheetRender {
  grid: string[][];
  /** Recipient indices rendered, in sheet order. */
  used: number[];
  /** Recipient indices a Skip Record If rule skipped. */
  skipped: number[];
}

/**
 * Render a label sheet against recipients. The first label uses the
 * first included recipient; a `{{NextRecord}}` marker advances to
 * the next included recipient before its label renders, a label
 * without one repeats the current recipient, and labels past the
 * last recipient render empty.
 */
export function renderLabelSheet(value: unknown, table: RecipientTable): LabelSheetRender {
  const cells = normalizeCells(value);
  const recipients = normalizeRecipientTable(table);
  const mapping = matchFields(recipients.fields);
  const included = recipients.records
    .map((record, index) => ({ record, index }))
    .filter(({ index }) => recipients.included[index]);
  const used: number[] = [];
  const skipped: number[] = [];
  let cursor = -1;
  const grid = cells.map((row) =>
    row.map((cell) => {
      const advances = NEXT_RECORD_PREFIX.test(cell);
      const template = cell.replace(NEXT_RECORD_PREFIX, '');
      if (cursor < 0 || advances) cursor++;
      // Skip Record If consumes recipients until one renders.
      while (cursor < included.length) {
        const current = included[cursor] as { record: Record<string, string>; index: number };
        const text = renderMerge(template, current.record, {
          mapping,
          recordNumber: cursor + 1,
        });
        if (text !== null) {
          if (used[used.length - 1] !== current.index) used.push(current.index);
          return text;
        }
        skipped.push(current.index);
        cursor++;
      }
      return '';
    }),
  );
  return { grid, used, skipped };
}

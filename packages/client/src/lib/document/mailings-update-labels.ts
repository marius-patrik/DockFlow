/**
 * Document §8 Mailings — Update Labels engine
 * (.agents/notes/requirements/document-mailings.md).
 *
 * Word's "Update Labels" copies the first label's contents to every
 * other label cell on the sheet, prefixing each subsequent cell with
 * a «Next Record» field so each label merges the next recipient.
 * Pure and junk-tolerant like `mailings.ts`: grids normalise
 * defensively (ragged rows padded, caps honoured), an empty or
 * out-of-range source refuses by name and leaves the grid unchanged
 * (fail-closed, never a silent no-op), and re-running an update on
 * an already-updated sheet is idempotent. `renderLabelGrid` renders
 * a (possibly updated) sheet against a recipient table honouring the
 * Next Record markers in reading order. Panel wiring remains
 * separate checklist work.
 */
import { type RecipientTable, renderMerge } from './mailings';

/** 1-based label cell reference, matching `labelSheet` single-label. */
export interface LabelCellRef {
  row: number;
  column: number;
}

export type LabelMarkerStyle = 'guillemet' | 'braces';

export interface UpdateLabelsOptions {
  /** Label cell holding the template; defaults to the first label. */
  source?: LabelCellRef;
  /** Next Record marker written into propagated cells. */
  marker?: LabelMarkerStyle;
}

export interface UpdateLabelsResult {
  grid: string[][];
  /** Source template with any leading Next Record markers stripped. */
  template: string;
  source: LabelCellRef;
  /** Cells whose contents changed, in reading order. */
  updatedCells: LabelCellRef[];
  /** Named refusals (`empty-label-grid`, `source-out-of-range`, `empty-source-label`). */
  issues: string[];
  changed: boolean;
}

export interface RenderLabelGridResult {
  grid: string[][];
  /** Recipient record indices rendered, in reading order (repeats kept). */
  recordsUsed: number[];
}

const MAX_ROWS = 200;
const MAX_COLUMNS = 50;
const MAX_CELL_CHARS = 100_000;

const MARKERS: Record<LabelMarkerStyle, string> = {
  guillemet: '«Next Record»',
  braces: '{{NextRecord}}',
};

// Leading Next Record field in either spelling, repeated markers included.
const LEADING_NEXT_RECORD =
  /^(?:\s*(?:«\s*Next\s*Record\s*»|\{\{\s*Next\s*Record\s*\}\}|\{\{NextRecord\}\})(?:\r?\n)?)+/;

/** Normalise unknown input into a rectangular grid of label strings. */
export function normalizeLabelGrid(value: unknown): string[][] {
  if (!Array.isArray(value)) return [];
  const rows = value
    .slice(0, MAX_ROWS)
    .map((row) =>
      (Array.isArray(row) ? row : [row])
        .slice(0, MAX_COLUMNS)
        .map((cell) =>
          (typeof cell === 'string' ? cell : cell == null ? '' : String(cell)).slice(
            0,
            MAX_CELL_CHARS,
          ),
        ),
    );
  const columns = Math.max(0, ...rows.map((row) => row.length));
  return rows.map((row) => [...row, ...Array<string>(columns - row.length).fill('')]);
}

/** Split a label cell into its template text and Next Record prefix. */
export function labelCellTemplate(cell: string): { template: string; nextRecord: boolean } {
  const match = cell.match(LEADING_NEXT_RECORD);
  if (!match) return { template: cell, nextRecord: false };
  return { template: cell.slice(match[0].length), nextRecord: true };
}

/**
 * Propagate the source label to every cell on the sheet. The first
 * cell in reading order carries the bare template; every later cell
 * is prefixed with the Next Record marker so it merges the next
 * recipient. Dimensions are preserved; prior cell contents outside
 * the source are overwritten, as in Word.
 */
export function updateLabels(
  value: unknown,
  options: UpdateLabelsOptions = {},
): UpdateLabelsResult {
  const grid = normalizeLabelGrid(value);
  const source = options.source ?? { row: 1, column: 1 };
  const refuse = (issue: string): UpdateLabelsResult => ({
    grid,
    template: '',
    source,
    updatedCells: [],
    issues: [issue],
    changed: false,
  });
  if (grid.length === 0 || (grid[0]?.length ?? 0) === 0) return refuse('empty-label-grid');
  if (
    !Number.isInteger(source.row) ||
    !Number.isInteger(source.column) ||
    source.row < 1 ||
    source.column < 1 ||
    source.row > grid.length ||
    source.column > (grid[0]?.length ?? 0)
  )
    return refuse('source-out-of-range');
  const template = labelCellTemplate(grid[source.row - 1]?.[source.column - 1] ?? '').template;
  if (!template.trim()) return refuse('empty-source-label');
  const marker = MARKERS[options.marker ?? 'guillemet'];
  const updatedCells: LabelCellRef[] = [];
  let flat = 0;
  const next = grid.map((row, r) =>
    row.map((cell, c) => {
      const propagated = flat++ === 0 ? template : marker + template;
      if (propagated !== cell) updatedCells.push({ row: r + 1, column: c + 1 });
      return propagated;
    }),
  );
  return {
    grid: next,
    template,
    source,
    updatedCells,
    issues: [],
    changed: updatedCells.length > 0,
  };
}

/**
 * Render a label sheet against recipients in reading order. A cell
 * without a Next Record marker renders the current recipient; a
 * marked cell advances to the next included recipient first. Cells
 * past the last included recipient render empty.
 */
export function renderLabelGrid(value: unknown, table: RecipientTable): RenderLabelGridResult {
  const grid = normalizeLabelGrid(value);
  const included = table.records.map((_, i) => i).filter((i) => table.included[i]);
  const recordsUsed: number[] = [];
  let cursor = 0;
  const rendered = grid.map((row) =>
    row.map((cell) => {
      const { template, nextRecord } = labelCellTemplate(cell);
      if (nextRecord) cursor++;
      const index = included[cursor];
      if (index === undefined || !template.trim()) return '';
      recordsUsed.push(index);
      return renderMerge(template, table.records[index] ?? {}, { recordNumber: cursor + 1 }) ?? '';
    }),
  );
  return { grid: rendered, recordsUsed };
}

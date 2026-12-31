/**
 * Document §8 Mailings — Update Labels
 * (.agents/requirements/document-mailings.md).
 *
 * Word's label main document is a grid whose first cell holds the
 * address block / merge fields and whose remaining cells hold a
 * Next Record field followed by the same content. Editing the first
 * label and choosing Update Labels propagates that content to every
 * other label. This pure engine performs exactly that propagation
 * over a string grid: the source cell is normalised to its body
 * (any leading Next Record markers stripped), every other existing
 * cell becomes marker + separator + body, and the report names the
 * cells that were stale, already current, and updated. An empty
 * source body or an out-of-grid source leaves the grid untouched
 * (fail-closed: labels are never wiped by an empty first label).
 * With `advanceRecord: false` every label receives the bare body,
 * which is the full-page-of-the-same-label shape.
 */

export interface LabelCellRef {
  row: number;
  column: number;
}

export interface UpdateLabelsOptions {
  /** Source label cell, 0-based. Defaults to the top-left label. */
  source?: LabelCellRef | undefined;
  /** Next Record marker prefixed to propagated labels. */
  nextRecordMarker?: string | undefined;
  /** Text between the marker and the propagated body. */
  separator?: string | undefined;
  /** False propagates the bare body (same label on the full page). */
  advanceRecord?: boolean | undefined;
}

export interface UpdateLabelsResult {
  status: 'updated' | 'empty-grid' | 'empty-source' | 'invalid-source';
  grid: string[][];
  source: LabelCellRef;
  body: string;
  updated: LabelCellRef[];
  alreadyCurrent: LabelCellRef[];
}

const MAX_ROWS = 500;
const MAX_COLUMNS = 100;
const MAX_CELL_CHARS = 20_000;
const KNOWN_MARKERS = ['«Next Record»', '{{NextRecord}}', '{{Next Record}}'];

function normalizeGrid(value: unknown): string[][] {
  if (!Array.isArray(value)) return [];
  return value
    .slice(0, MAX_ROWS)
    .map((row) =>
      Array.isArray(row)
        ? row
            .slice(0, MAX_COLUMNS)
            .map((cell) => (typeof cell === 'string' ? cell.slice(0, MAX_CELL_CHARS) : ''))
        : [],
    );
}

function stripLeadingMarkers(body: string, markers: string[]): string {
  let out = body;
  for (;;) {
    const trimmed = out.replace(/^\s+/, '');
    const marker = markers.find((candidate) => candidate && trimmed.startsWith(candidate));
    if (!marker) return trimmed.trimEnd();
    out = trimmed.slice(marker.length);
  }
}

export function updateLabels(
  gridInput: unknown,
  options: UpdateLabelsOptions = {},
): UpdateLabelsResult {
  const grid = normalizeGrid(gridInput);
  const source: LabelCellRef = {
    row: options.source?.row ?? 0,
    column: options.source?.column ?? 0,
  };
  const marker = options.nextRecordMarker?.trim() || '«Next Record»';
  const separator = options.separator ?? '\n';
  const markers = [...new Set([marker, ...KNOWN_MARKERS])];

  if (grid.length === 0 || grid.every((row) => row.length === 0)) {
    return { status: 'empty-grid', grid, source, body: '', updated: [], alreadyCurrent: [] };
  }
  const sourceRow = Number.isInteger(source.row) ? grid[source.row] : undefined;
  const sourceCell =
    sourceRow && Number.isInteger(source.column) ? sourceRow[source.column] : undefined;
  if (sourceCell === undefined) {
    return { status: 'invalid-source', grid, source, body: '', updated: [], alreadyCurrent: [] };
  }
  const body = stripLeadingMarkers(sourceCell, markers);
  if (!body) {
    return { status: 'empty-source', grid, source, body: '', updated: [], alreadyCurrent: [] };
  }

  const propagated = options.advanceRecord === false ? body : `${marker}${separator}${body}`;
  const updated: LabelCellRef[] = [];
  const alreadyCurrent: LabelCellRef[] = [];
  const nextGrid = grid.map((row, rowIndex) =>
    row.map((cell, columnIndex) => {
      if (rowIndex === source.row && columnIndex === source.column) return body;
      const desired = propagated;
      if (cell === desired) alreadyCurrent.push({ row: rowIndex, column: columnIndex });
      else updated.push({ row: rowIndex, column: columnIndex });
      return desired;
    }),
  );
  return { status: 'updated', grid: nextGrid, source, body, updated, alreadyCurrent };
}

import { parseA1Range, type SheetRange } from './sheet-a1-range';
import {
  blankOutline,
  columnIndex,
  columnLetters,
  type SheetOutline,
  type SheetWorkbook,
  type SheetWorksheet,
} from './sheet-model';
import { deleteRows, insertRows } from './sheet-structure';

/**
 * Data > Outline & Subtotal engine (docs/plans/sheet-outline.md).
 * Pure functions over SheetWorkbook; procedures run them server-side.
 * Excel model: detail rows/columns carry an outline level 1-7, the
 * summary row/column after (or before) a run carries a lower level,
 * collapsing a summary hides its contiguous deeper-level detail.
 */

export type OutlineAxis = 'rows' | 'columns';
export type SubtotalFunction =
  | 'average'
  | 'count'
  | 'countNums'
  | 'max'
  | 'min'
  | 'product'
  | 'stdDev'
  | 'stdDevP'
  | 'sum'
  | 'var'
  | 'varP';

/** SUBTOTAL 10x codes ignore manually hidden rows, as Excel writes. */
export const SUBTOTAL_CODES: Record<SubtotalFunction, number> = {
  average: 101,
  countNums: 102,
  count: 103,
  max: 104,
  min: 105,
  product: 106,
  stdDev: 107,
  stdDevP: 108,
  sum: 109,
  var: 110,
  varP: 111,
};

export interface OutlineGroup {
  axis: OutlineAxis;
  /** Summary row/column index that collapses the group. */
  summaryIndex: number;
  detailStart: number;
  detailEnd: number;
  level: number;
  collapsed: boolean;
}

function clone(workbook: SheetWorkbook): SheetWorkbook {
  return structuredClone(workbook);
}

function pickSheet(workbook: SheetWorkbook, sheetName?: string): SheetWorksheet {
  const sheet =
    (sheetName &&
      Object.values(workbook.sheets).find(
        (s) => s.name.toLowerCase() === sheetName.toLowerCase(),
      )) ||
    workbook.sheets[workbook.sheetOrder[0] as string];
  if (!sheet) throw new Error('Workbook has no sheets');
  sheet.outline ??= blankOutline();
  return sheet;
}

function requireRange(text: string): SheetRange {
  const range = parseA1Range(text);
  if (!range) throw new Error(`Invalid range: ${text}`);
  return range;
}

function levelsOf(sheet: SheetWorksheet, axis: OutlineAxis): Record<string, number> {
  return axis === 'rows' ? sheet.outline.rowLevels : sheet.outline.columnLevels;
}

function levelAt(sheet: SheetWorksheet, axis: OutlineAxis, index: number): number {
  return levelsOf(sheet, axis)[String(index)] ?? 0;
}

function summaryAfter(sheet: SheetWorksheet, axis: OutlineAxis): boolean {
  return axis === 'rows' ? sheet.outline.summaryBelow : sheet.outline.summaryRight;
}

/** Detail span for a summary index, or null when it summarises nothing. */
function detailSpan(
  sheet: SheetWorksheet,
  axis: OutlineAxis,
  summaryIndex: number,
): { start: number; end: number; level: number } | null {
  const summaryLevel = levelAt(sheet, axis, summaryIndex);
  let start: number;
  let end: number;
  if (summaryAfter(sheet, axis)) {
    end = summaryIndex - 1;
    start = end;
    while (start >= 0 && levelAt(sheet, axis, start) > summaryLevel) start -= 1;
    start += 1;
  } else {
    start = summaryIndex + 1;
    end = start;
    while (levelAt(sheet, axis, end) > summaryLevel) end += 1;
    end -= 1;
  }
  if (end < start) return null;
  let level = Number.POSITIVE_INFINITY;
  for (let i = start; i <= end; i++) level = Math.min(level, levelAt(sheet, axis, i));
  return { start, end, level };
}

export function outlineGroups(sheet: SheetWorksheet, axis: OutlineAxis): OutlineGroup[] {
  const collapsed = new Set(
    axis === 'rows' ? sheet.outline.collapsedRows : sheet.outline.collapsedColumns,
  );
  const indexes = Object.keys(levelsOf(sheet, axis)).map(Number);
  if (indexes.length === 0) return [];
  const max = Math.max(...indexes) + 2;
  const groups: OutlineGroup[] = [];
  const seen = new Set<string>();
  for (let summary = 0; summary <= max; summary++) {
    const span = detailSpan(sheet, axis, summary);
    if (!span) continue;
    // A summary only owns the run at its own level boundary: the
    // detail edge nearest the summary must be exactly one level
    // deeper than the summary, else an inner summary owns it.
    const edge = summaryAfter(sheet, axis) ? span.end : span.start;
    if (levelAt(sheet, axis, edge) !== levelAt(sheet, axis, summary) + 1) continue;
    const key = `${span.start}-${span.end}-${span.level}`;
    if (seen.has(key)) continue;
    seen.add(key);
    groups.push({
      axis,
      summaryIndex: summary,
      detailStart: span.start,
      detailEnd: span.end,
      level: span.level,
      collapsed: collapsed.has(summary),
    });
  }
  return groups.sort((a, b) => a.detailStart - b.detailStart || a.level - b.level);
}

/** Re-derive hidden flags for grouped rows/columns from collapse state. */
function applyHidden(sheet: SheetWorksheet): void {
  for (const axis of ['rows', 'columns'] as const) {
    const data = axis === 'rows' ? sheet.rowData : sheet.columnData;
    const hidden = new Set<number>();
    for (const group of outlineGroups(sheet, axis)) {
      if (!group.collapsed) continue;
      for (let i = group.detailStart; i <= group.detailEnd; i++) {
        if (levelAt(sheet, axis, i) >= group.level) hidden.add(i);
      }
    }
    for (const [key, entry] of Object.entries(data)) {
      const index = Number(key);
      if (levelAt(sheet, axis, index) === 0) continue;
      if (hidden.has(index)) entry.hd = 1;
      else delete entry.hd;
    }
    for (const index of hidden) {
      data[String(index)] ??= {};
      (data[String(index)] as { hd?: number }).hd = 1;
    }
  }
}

export function outlineInfo(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined } = {},
) {
  const sheet = pickSheet(clone(workbook), options.sheetName);
  const rowGroups = outlineGroups(sheet, 'rows');
  const columnGroups = outlineGroups(sheet, 'columns');
  const maxOf = (levels: Record<string, number>) =>
    Object.values(levels).reduce((m, l) => Math.max(m, l), 0);
  return {
    sheet: sheet.name,
    settings: {
      summaryBelow: sheet.outline.summaryBelow,
      summaryRight: sheet.outline.summaryRight,
      showSymbols: sheet.outline.showSymbols,
    },
    rowGroups,
    columnGroups,
    maxRowLevel: maxOf(sheet.outline.rowLevels),
    maxColumnLevel: maxOf(sheet.outline.columnLevels),
    rowBreaks: [...sheet.outline.rowBreaks].sort((a, b) => a - b),
  };
}

function shiftLevels(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; axis: OutlineAxis },
  delta: 1 | -1,
) {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const range = requireRange(options.range);
  const start = options.axis === 'rows' ? range.startRow : range.startColumn;
  const end = options.axis === 'rows' ? range.endRow : range.endColumn;
  const levels = levelsOf(sheet, options.axis);
  let changed = 0;
  for (let i = start; i <= end; i++) {
    const current = levels[String(i)] ?? 0;
    const updated = Math.min(7, Math.max(0, current + delta));
    if (updated === current) continue;
    changed += 1;
    if (updated === 0) delete levels[String(i)];
    else levels[String(i)] = updated;
  }
  if (delta < 0) {
    // Drop collapse entries whose group no longer exists.
    const valid = new Set(outlineGroups(sheet, options.axis).map((g) => g.summaryIndex));
    if (options.axis === 'rows')
      sheet.outline.collapsedRows = sheet.outline.collapsedRows.filter((i) => valid.has(i));
    else
      sheet.outline.collapsedColumns = sheet.outline.collapsedColumns.filter((i) =>
        valid.has(i),
      );
  }
  applyHidden(sheet);
  return { workbook: next, changed, info: outlineInfo(next, options) };
}

export function groupRange(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; axis: OutlineAxis },
) {
  return shiftLevels(workbook, options, 1);
}

export function ungroupRange(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; axis: OutlineAxis },
) {
  return shiftLevels(workbook, options, -1);
}

export function setGroupCollapsed(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    axis: OutlineAxis;
    summaryIndex: number;
    collapsed: boolean;
  },
) {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const group = outlineGroups(sheet, options.axis).find(
    (g) => g.summaryIndex === options.summaryIndex,
  );
  if (!group) throw new Error(`No outline group summarised at ${options.summaryIndex}`);
  const list =
    options.axis === 'rows' ? sheet.outline.collapsedRows : sheet.outline.collapsedColumns;
  const updated = options.collapsed
    ? [...new Set([...list, options.summaryIndex])]
    : list.filter((i) => i !== options.summaryIndex);
  if (options.axis === 'rows') sheet.outline.collapsedRows = updated;
  else sheet.outline.collapsedColumns = updated;
  applyHidden(sheet);
  return { workbook: next, info: outlineInfo(next, options) };
}

/** Level buttons 1-8: show detail shallower than `level`, collapse the rest. */
export function showOutlineLevel(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; axis: OutlineAxis; level: number },
) {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const level = Math.min(8, Math.max(1, Math.trunc(options.level)));
  const collapsed = outlineGroups(sheet, options.axis)
    .filter((g) => g.level >= level)
    .map((g) => g.summaryIndex);
  if (options.axis === 'rows') sheet.outline.collapsedRows = collapsed;
  else sheet.outline.collapsedColumns = collapsed;
  applyHidden(sheet);
  return { workbook: next, info: outlineInfo(next, options) };
}

export function setOutlineSettings(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    summaryBelow?: boolean | undefined;
    summaryRight?: boolean | undefined;
    showSymbols?: boolean | undefined;
  },
) {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  if (options.summaryBelow !== undefined) sheet.outline.summaryBelow = options.summaryBelow;
  if (options.summaryRight !== undefined) sheet.outline.summaryRight = options.summaryRight;
  if (options.showSymbols !== undefined) sheet.outline.showSymbols = options.showSymbols;
  applyHidden(sheet);
  return { workbook: next, info: outlineInfo(next, options) };
}

export function clearOutline(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined } = {},
) {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  for (const axis of ['rows', 'columns'] as const) {
    const data = axis === 'rows' ? sheet.rowData : sheet.columnData;
    for (const key of Object.keys(levelsOf(sheet, axis))) {
      const entry = data[key];
      if (entry) delete entry.hd;
    }
  }
  sheet.outline = { ...blankOutline(), rowBreaks: sheet.outline.rowBreaks };
  return { workbook: next, info: outlineInfo(next, options) };
}

const AGGREGATE_FORMULA =
  /^=\s*(SUM|AVERAGE|COUNT|COUNTA|MAX|MIN|PRODUCT|SUBTOTAL|AGGREGATE)\s*\(\s*(?:\d+\s*,\s*)?(?:\d+\s*,\s*)?\$?([A-Z]{1,3})\$?(\d+)\s*:\s*\$?\2\$?(\d+)\s*\)$/i;

/** Auto Outline: group each block a summary formula aggregates. */
export function autoOutline(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range?: string | undefined } = {},
) {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const bounds = options.range ? requireRange(options.range) : null;
  let groups = 0;
  for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
    const row = Number(rowKey);
    if (bounds && (row < bounds.startRow || row > bounds.endRow)) continue;
    for (const cell of Object.values(cols)) {
      const match = cell.f ? AGGREGATE_FORMULA.exec(cell.f) : null;
      if (!match) continue;
      const start = Number(match[3]) - 1;
      const end = Number(match[4]) - 1;
      // Summary directly below its block (or above when configured).
      const adjacent = sheet.outline.summaryBelow ? end === row - 1 : start === row + 1;
      if (!adjacent || end <= start) continue;
      for (let r = start; r <= end; r++) {
        const current = sheet.outline.rowLevels[String(r)] ?? 0;
        sheet.outline.rowLevels[String(r)] = Math.min(7, current + 1);
      }
      groups += 1;
      break;
    }
  }
  applyHidden(sheet);
  return { workbook: next, groups, info: outlineInfo(next, options) };
}

/* ------------------------------------------------------------------ */
/* Subtotals                                                           */
/* ------------------------------------------------------------------ */

function cellValue(sheet: SheetWorksheet, row: number, column: number): unknown {
  return sheet.cellData[String(row)]?.[String(column)]?.v ?? null;
}

function resolveColumn(
  sheet: SheetWorksheet,
  range: SheetRange,
  input: string | number,
): number {
  if (typeof input === 'number') return input;
  const trimmed = input.trim();
  // Header names win over column letters ("Qty" is a header, not QTY).
  for (let c = range.startColumn; c <= range.endColumn; c++) {
    if (String(cellValue(sheet, range.startRow, c) ?? '').toLowerCase() === trimmed.toLowerCase())
      return c;
  }
  if (/^[A-Za-z]{1,3}$/.test(trimmed)) return columnIndex(trimmed);
  throw new Error(`Column not found: ${input}`);
}

function isSubtotalRow(sheet: SheetWorksheet, row: number): boolean {
  const cols = sheet.cellData[String(row)];
  if (!cols) return false;
  let hasSubtotal = false;
  let hasTotalLabel = false;
  for (const cell of Object.values(cols)) {
    if (cell.f && /^=\s*SUBTOTAL\s*\(/i.test(cell.f)) hasSubtotal = true;
    if (typeof cell.v === 'string' && /\bTotal$/.test(cell.v.trim())) hasTotalLabel = true;
  }
  return hasSubtotal && hasTotalLabel;
}

export function removeSubtotals(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range?: string | undefined } = {},
) {
  let next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const bounds = options.range ? requireRange(options.range) : null;
  const rows: number[] = [];
  for (const rowKey of Object.keys(sheet.cellData)) {
    const row = Number(rowKey);
    if (bounds && (row < bounds.startRow || row > bounds.endRow)) continue;
    if (isSubtotalRow(sheet, row)) rows.push(row);
  }
  rows.sort((a, b) => b - a);
  for (const row of rows) {
    next = deleteRows(next, {
      sheetName: sheet.name,
      range: `A${row + 1}:A${row + 1}`,
    }).workbook;
  }
  const after = pickSheet(next, options.sheetName);
  // Subtotal outline goes with the rows; breaks inside the block too.
  after.outline.rowLevels = {};
  after.outline.collapsedRows = [];
  if (bounds) {
    after.outline.rowBreaks = after.outline.rowBreaks.filter(
      (b) => b < bounds.startRow || b > bounds.endRow,
    );
  } else {
    after.outline.rowBreaks = [];
  }
  for (const entry of Object.values(after.rowData)) delete entry.hd;
  return { workbook: next, removed: rows.length, info: outlineInfo(next, options) };
}

export interface SubtotalOptions {
  sheetName?: string | undefined;
  /** Data range including the header row. */
  range: string;
  groupByColumn: string | number;
  columns: (string | number)[];
  fn?: SubtotalFunction | undefined;
  replace?: boolean | undefined;
  pageBreakBetween?: boolean | undefined;
  summaryBelow?: boolean | undefined;
}

export function applySubtotals(workbook: SheetWorkbook, options: SubtotalOptions) {
  const fn = options.fn ?? 'sum';
  const code = SUBTOTAL_CODES[fn];
  let next = clone(workbook);
  let sheet = pickSheet(next, options.sheetName);
  const range = requireRange(options.range);
  if (range.endRow <= range.startRow) throw new Error('Subtotal range needs data rows');
  const groupColumn = resolveColumn(sheet, range, options.groupByColumn);
  const valueColumns = options.columns.map((c) => resolveColumn(sheet, range, c));
  if (valueColumns.length === 0) throw new Error('Choose at least one subtotal column');
  const summaryBelow = options.summaryBelow ?? sheet.outline.summaryBelow;

  if (options.replace ?? true) {
    const removed = removeSubtotals(next, {
      sheetName: sheet.name,
      range: options.range,
    });
    if (removed.removed > 0) {
      next = removed.workbook;
      sheet = pickSheet(next, options.sheetName);
    }
  }

  // Contiguous runs of equal key values in the data rows.
  const runs: { key: unknown; start: number; end: number }[] = [];
  for (let row = range.startRow + 1; row <= range.endRow; row++) {
    const key = cellValue(sheet, row, groupColumn);
    const last = runs[runs.length - 1];
    if (last && String(last.key ?? '') === String(key ?? '')) last.end = row;
    else runs.push({ key, start: row, end: row });
  }

  // Insert subtotal rows bottom-up so earlier indexes stay valid.
  // Each insertion shifts the runs below it; track the offset instead
  // by processing in reverse and recording final positions.
  const inserted: { run: (typeof runs)[number]; subtotalRow: number; shift: number }[] = [];
  let shift = 0;
  const ordered = summaryBelow ? [...runs].reverse() : [...runs].reverse();
  for (const run of ordered) {
    const at = summaryBelow ? run.end + 1 : run.start;
    next = insertRows(next, { sheetName: sheet.name, range: `A${at + 1}:A${at + 1}` }).workbook;
    inserted.push({ run, subtotalRow: at, shift });
    shift += 1;
  }
  // Grand total row.
  const grandAt = summaryBelow ? range.endRow + runs.length + 1 : range.startRow + 1;
  next = insertRows(next, {
    sheetName: sheet.name,
    range: `A${grandAt + 1}:A${grandAt + 1}`,
  }).workbook;
  sheet = pickSheet(next, options.sheetName);
  sheet.outline.summaryBelow = summaryBelow;

  const labelColumn = range.startColumn;
  const writeRow = (
    row: number,
    label: string,
    detailStart: number,
    detailEnd: number,
    bold: boolean,
  ) => {
    sheet.cellData[String(row)] ??= {};
    const cols = sheet.cellData[String(row)] as Record<string, { v?: unknown; f?: string; s?: unknown }>;
    cols[String(labelColumn)] = { v: label, ...(bold ? { s: { bl: 1 } } : {}) };
    for (const column of valueColumns) {
      const letters = columnLetters(column);
      cols[String(column)] = {
        f: `=SUBTOTAL(${code},${letters}${detailStart + 1}:${letters}${detailEnd + 1})`,
        ...(bold ? { s: { bl: 1 } } : {}),
      };
    }
  };

  // Final positions: a run's detail rows shift by insertions above it.
  const breaks: number[] = [];
  for (const { run } of inserted) {
    const above = inserted.filter((entry) =>
      summaryBelow
        ? entry.run.end < run.start
        : entry.run.start < run.start || entry.run === run,
    ).length;
    const grandAbove = summaryBelow ? 0 : 1;
    const detailStart = run.start + above + grandAbove;
    const detailEnd = run.end + above + grandAbove;
    const subtotalRow = summaryBelow ? detailEnd + 1 : detailStart - 1;
    writeRow(subtotalRow, `${String(run.key ?? '')} Total`, detailStart, detailEnd, false);
    for (let r = detailStart; r <= detailEnd; r++) sheet.outline.rowLevels[String(r)] = 2;
    sheet.outline.rowLevels[String(subtotalRow)] = 1;
    if (options.pageBreakBetween && run !== runs[runs.length - 1]) {
      breaks.push(summaryBelow ? subtotalRow + 1 : subtotalRow);
    }
  }
  const dataStart = range.startRow + 1 + (summaryBelow ? 0 : runs.length + 1);
  const dataEnd = range.endRow + runs.length + (summaryBelow ? 0 : 1);
  writeRow(grandAt, 'Grand Total', dataStart, dataEnd, true);
  sheet.outline.rowBreaks = [...new Set([...sheet.outline.rowBreaks, ...breaks])].sort(
    (a, b) => a - b,
  );
  applyHidden(sheet);
  return {
    workbook: next,
    groups: runs.length,
    info: outlineInfo(next, options),
  };
}

export type { SheetOutline };

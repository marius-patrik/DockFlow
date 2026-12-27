import { parseA1Range, type SheetRange } from './sheet-a1-range';
import {
  columnIndex,
  columnLetters,
  type SheetCell,
  type SheetWorkbook,
  type SheetWorksheet,
} from './sheet-model';

/**
 * Home Cells structural operations engine (docs/plans/sheet-structure.md).
 * Pure functions over SheetWorkbook; procedures run them server-side.
 * Structural edits rewrite references with Excel semantics.
 */

const MAX_ROWS = 1_048_576;
const MAX_COLUMNS = 16_384;

function clone(workbook: SheetWorkbook): SheetWorkbook {
  return structuredClone(workbook);
}

function pickSheet(workbook: SheetWorkbook, sheetName?: string): SheetWorksheet {
  const sheet =
    (sheetName && Object.values(workbook.sheets).find((s) => s.name === sheetName)) ||
    workbook.sheets[workbook.sheetOrder[0] as string];
  if (!sheet) throw new Error('Workbook has no sheets');
  return sheet;
}

function requireSheet(workbook: SheetWorkbook, sheetName: string): SheetWorksheet {
  const sheet = Object.values(workbook.sheets).find(
    (s) => s.name.toLowerCase() === sheetName.toLowerCase(),
  );
  if (!sheet) throw new Error(`Sheet not found: ${sheetName}`);
  return sheet;
}

function requireRange(text: string): SheetRange {
  const range = parseA1Range(text);
  if (!range) throw new Error(`Invalid range: ${text}`);
  return range;
}

function quoteSheetName(name: string): string {
  return /^[A-Za-z_][A-Za-z0-9_.]*$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`;
}

/** Excel sheet-name rules; returns an error message or null. */
export function sheetNameError(workbook: SheetWorkbook, name: string, exceptId?: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Sheet name cannot be empty';
  if (trimmed.length > 31) return 'Sheet name cannot exceed 31 characters';
  if (/[\\/?*[\]:]/.test(trimmed)) return 'Sheet name cannot contain \\ / ? * [ ] :';
  if (/^history$/i.test(trimmed)) return '“History” is a reserved sheet name';
  const clash = Object.values(workbook.sheets).some(
    (s) => s.id !== exceptId && s.name.toLowerCase() === trimmed.toLowerCase(),
  );
  if (clash) return `A sheet named “${trimmed}” already exists`;
  return null;
}

function uniqueSheetName(workbook: SheetWorkbook, base: string): string {
  const clean = base.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Sheet';
  if (!sheetNameError(workbook, clean)) return clean;
  for (let n = 2; n < 1000; n++) {
    const suffix = ` (${n})`;
    const candidate = `${clean.slice(0, 31 - suffix.length)}${suffix}`;
    if (!sheetNameError(workbook, candidate)) return candidate;
  }
  throw new Error('Could not find a free sheet name');
}

/* ------------------------------------------------------------------ */
/* Reference rewriting                                                 */
/* ------------------------------------------------------------------ */

interface AxisEdit {
  axis: 'row' | 'column';
  kind: 'insert' | 'delete';
  /** Zero-based first inserted/deleted row or column. */
  at: number;
  count: number;
  /** Band on the other axis for insert/delete-cells; undefined = all. */
  bandStart?: number;
  bandEnd?: number;
}

/**
 * Adjust one axis span [start, end] under an edit. Returns the new span,
 * or null when the span was deleted entirely. `otherStart`/`otherEnd`
 * are the span's coordinates on the other axis (band test for
 * insert/delete-cells: endpoints move only inside the band, a range
 * expands only when the band covers its whole other-axis span).
 */
function adjustSpan(
  start: number,
  end: number,
  otherStart: number,
  otherEnd: number,
  edit: AxisEdit,
): [number, number] | null {
  const inBand = (other: number) =>
    edit.bandStart === undefined || (other >= edit.bandStart && other <= (edit.bandEnd as number));
  const coversBand =
    edit.bandStart === undefined ||
    (otherStart >= edit.bandStart && otherEnd <= (edit.bandEnd as number));
  if (edit.kind === 'insert') {
    const newStart = start >= edit.at && inBand(otherStart) ? start + edit.count : start;
    let newEnd = end;
    if (end >= edit.at) {
      if (start >= edit.at) newEnd = inBand(otherEnd) ? end + edit.count : end;
      else if (coversBand) newEnd = end + edit.count;
    }
    return [newStart, newEnd];
  }
  const deleteEnd = edit.at + edit.count - 1;
  const shift = (value: number, other: number, isStart: boolean): number | null => {
    if (!inBand(other)) return value;
    if (value < edit.at) return value;
    if (value > deleteEnd) return value - edit.count;
    // Inside the deleted band.
    if (start === end) return null;
    return isStart ? edit.at : edit.at - 1;
  };
  const newStart = shift(start, otherStart, true);
  const newEnd = shift(end, otherEnd, false);
  if (newStart === null || newEnd === null || newEnd < newStart) return null;
  return [newStart, newEnd];
}

/** Adjust a cell range under an edit; null when deleted entirely. */
function adjustRange(range: SheetRange, edit: AxisEdit): SheetRange | null {
  if (edit.axis === 'row') {
    const rows = adjustSpan(range.startRow, range.endRow, range.startColumn, range.endColumn, edit);
    if (!rows) return null;
    return { ...range, startRow: rows[0], endRow: rows[1] };
  }
  const cols = adjustSpan(range.startColumn, range.endColumn, range.startRow, range.endRow, edit);
  if (!cols) return null;
  return { ...range, startColumn: cols[0], endColumn: cols[1] };
}

const REF_PATTERN =
  /^(?:'((?:[^']|'')+)'|([A-Za-z_][A-Za-z0-9_.]*))?!?(?:(\$?)([A-Za-z]{1,3})(\$?)(\d+)(?::(\$?)([A-Za-z]{1,3})(\$?)(\d+))?|(\$?)([A-Za-z]{1,3}):(\$?)([A-Za-z]{1,3})|(\$?)(\d+):(\$?)(\d+))/;

/**
 * Rewrite references to `editedSheet` in a formula under a structural
 * edit. Unqualified references belong to `currentSheet`. Deleted
 * references become `#REF!`; strings and function names are untouched.
 */
export function rewriteFormulaForEdit(
  formula: string,
  currentSheet: string,
  editedSheet: string,
  edit: AxisEdit,
): string {
  let out = '';
  let i = 0;
  while (i < formula.length) {
    const ch = formula[i] as string;
    if (ch === '"') {
      const end = formula.indexOf('"', i + 1);
      const stop = end === -1 ? formula.length : end + 1;
      out += formula.slice(i, stop);
      i = stop;
      continue;
    }
    const before = i === 0 ? '' : (formula[i - 1] as string);
    const match = /[A-Za-z0-9_.:]/.test(before) ? null : REF_PATTERN.exec(formula.slice(i));
    if (match) {
      const after = formula[i + match[0].length] ?? '';
      const hasPrefix = match[1] !== undefined || match[2] !== undefined;
      // A bare word with no digits/colon shape is a name, not a reference;
      // the pattern only matches reference shapes, but `LOG10(` must not
      // be read as column LOG row 10.
      if (after !== '(' && !/[A-Za-z0-9_]/.test(after)) {
        const targetSheet = hasPrefix
          ? ((match[1] as string | undefined)?.replace(/''/g, "'") ?? (match[2] as string))
          : currentSheet;
        if (targetSheet.toLowerCase() === editedSheet.toLowerCase()) {
          out += renderAdjusted(match, edit);
          i += match[0].length;
          continue;
        }
      }
    }
    out += ch;
    i += 1;
  }
  return out;
}

function renderAdjusted(match: RegExpExecArray, edit: AxisEdit): string {
  const prefix =
    match[1] !== undefined
      ? `${quoteSheetName((match[1] as string).replace(/''/g, "'"))}!`
      : match[2] !== undefined
        ? `${match[2]}!`
        : '';
  // Whole-column reference A:A — adjusts on the column axis only.
  if (match[12] !== undefined) {
    if (edit.axis !== 'column') return match[0];
    const span = adjustSpan(
      columnIndex(match[12] as string),
      columnIndex(match[14] as string),
      0,
      MAX_ROWS - 1,
      { ...edit, bandStart: undefined, bandEnd: undefined },
    );
    if (!span) return '#REF!';
    return `${prefix}${match[11]}${columnLetters(span[0])}:${match[13]}${columnLetters(span[1])}`;
  }
  // Whole-row reference 2:2 — adjusts on the row axis only.
  if (match[16] !== undefined) {
    if (edit.axis !== 'row') return match[0];
    const span = adjustSpan(
      Number(match[16]) - 1,
      Number(match[18]) - 1,
      0,
      MAX_COLUMNS - 1,
      { ...edit, bandStart: undefined, bandEnd: undefined },
    );
    if (!span) return '#REF!';
    return `${prefix}${match[15]}${span[0] + 1}:${match[17]}${span[1] + 1}`;
  }
  const range: SheetRange = {
    startColumn: columnIndex(match[4] as string),
    startRow: Number(match[6]) - 1,
    endColumn: match[8] ? columnIndex(match[8]) : columnIndex(match[4] as string),
    endRow: match[10] ? Number(match[10]) - 1 : Number(match[6]) - 1,
  };
  const adjusted = adjustRange(range, edit);
  if (!adjusted) return '#REF!';
  const start = `${match[3]}${columnLetters(adjusted.startColumn)}${match[5]}${adjusted.startRow + 1}`;
  if (!match[8]) return `${prefix}${start}`;
  return `${prefix}${start}:${match[7]}${columnLetters(adjusted.endColumn)}${match[9]}${adjusted.endRow + 1}`;
}

/** Rewrite every reference to the edited sheet across the workbook. */
function rewriteWorkbookReferences(
  workbook: SheetWorkbook,
  editedSheet: SheetWorksheet,
  edit: AxisEdit,
): void {
  for (const sheet of Object.values(workbook.sheets)) {
    for (const cols of Object.values(sheet.cellData)) {
      for (const cell of Object.values(cols)) {
        if (cell.f) cell.f = rewriteFormulaForEdit(cell.f, sheet.name, editedSheet.name, edit);
      }
    }
  }
  for (const defined of workbook.definedNames) {
    const scope = defined.scopeSheetId ? workbook.sheets[defined.scopeSheetId]?.name : undefined;
    defined.refersTo = rewriteFormulaForEdit(
      defined.refersTo,
      scope ?? '',
      editedSheet.name,
      edit,
    );
  }
  // Ranges living on the edited sheet itself.
  editedSheet.mergeData = editedSheet.mergeData
    .map((merge) => adjustRange(merge, edit))
    .filter((merge): merge is SheetRange => merge !== null);
  editedSheet.conditionalFormats = editedSheet.conditionalFormats
    .map((rule) => {
      const range = adjustRange(rule.range, edit);
      if (!range) return null;
      return {
        ...rule,
        range,
        formulae: rule.formulae.map((f) =>
          rewriteFormulaForEdit(f, editedSheet.name, editedSheet.name, edit),
        ),
      };
    })
    .filter((rule): rule is NonNullable<typeof rule> => rule !== null);
  editedSheet.dataValidations = editedSheet.dataValidations
    .map((rule) => {
      const range = adjustRange(rule.range, edit);
      if (!range) return null;
      return {
        ...rule,
        range,
        formulae: rule.formulae.map((f) =>
          rewriteFormulaForEdit(f, editedSheet.name, editedSheet.name, edit),
        ),
      };
    })
    .filter((rule): rule is NonNullable<typeof rule> => rule !== null);
  if (editedSheet.autoFilter) {
    const range = adjustRange(editedSheet.autoFilter.range, edit);
    if (!range) delete editedSheet.autoFilter;
    else {
      editedSheet.autoFilter = {
        range,
        criteria: editedSheet.autoFilter.criteria
          .map((criterion) => {
            if (edit.axis !== 'column') return criterion;
            const span = adjustSpan(criterion.column, criterion.column, range.startRow, range.endRow, edit);
            return span ? { ...criterion, column: span[0] } : null;
          })
          .filter((criterion): criterion is NonNullable<typeof criterion> => criterion !== null),
      };
    }
  }
  if (editedSheet.freeze && edit.bandStart === undefined) {
    const freeze = editedSheet.freeze;
    if (edit.axis === 'row' && freeze.ySplit > edit.at) {
      freeze.ySplit =
        edit.kind === 'insert'
          ? freeze.ySplit + edit.count
          : Math.max(0, freeze.ySplit - edit.count);
      freeze.startRow = freeze.ySplit;
    }
    if (edit.axis === 'column' && freeze.xSplit > edit.at) {
      freeze.xSplit =
        edit.kind === 'insert'
          ? freeze.xSplit + edit.count
          : Math.max(0, freeze.xSplit - edit.count);
      freeze.startColumn = freeze.xSplit;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Cell movement                                                       */
/* ------------------------------------------------------------------ */

function moveCellsForEdit(sheet: SheetWorksheet, edit: AxisEdit): number {
  let moved = 0;
  const next: SheetWorksheet['cellData'] = {};
  for (const [rowKey, cols] of Object.entries(sheet.cellData)) {
    const row = Number(rowKey);
    for (const [colKey, cell] of Object.entries(cols)) {
      const column = Number(colKey);
      let newRow = row;
      let newColumn = column;
      if (edit.axis === 'row') {
        const span = adjustSpan(row, row, column, column, edit);
        if (!span) continue;
        newRow = span[0];
      } else {
        const span = adjustSpan(column, column, row, row, edit);
        if (!span) continue;
        newColumn = span[0];
      }
      if (newRow >= MAX_ROWS || newColumn >= MAX_COLUMNS) {
        throw new Error('Insert would push cells past the sheet limit');
      }
      if (newRow !== row || newColumn !== column) moved += 1;
      next[String(newRow)] ??= {};
      (next[String(newRow)] as Record<string, SheetCell>)[String(newColumn)] = cell;
    }
  }
  sheet.cellData = next;
  return moved;
}

function shiftDimensionData(
  data: Record<string, { h?: number; w?: number; hd?: number }>,
  edit: AxisEdit,
): Record<string, { h?: number; w?: number; hd?: number }> {
  const next: typeof data = {};
  for (const [key, value] of Object.entries(data)) {
    const index = Number(key);
    const span = adjustSpan(index, index, 0, 0, { ...edit, bandStart: undefined, bandEnd: undefined });
    if (span) next[String(span[0])] = value;
  }
  return next;
}

function applyEdit(
  workbook: SheetWorkbook,
  sheetName: string | undefined,
  edit: AxisEdit,
): { workbook: SheetWorkbook; moved: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, sheetName);
  const moved = moveCellsForEdit(sheet, edit);
  if (edit.bandStart === undefined) {
    if (edit.axis === 'row') {
      sheet.rowData = shiftDimensionData(sheet.rowData, edit) as SheetWorksheet['rowData'];
      sheet.rowCount = Math.min(
        MAX_ROWS,
        Math.max(1, sheet.rowCount + (edit.kind === 'insert' ? edit.count : -edit.count)),
      );
    } else {
      sheet.columnData = shiftDimensionData(
        sheet.columnData,
        edit,
      ) as SheetWorksheet['columnData'];
      sheet.columnCount = Math.min(
        MAX_COLUMNS,
        Math.max(1, sheet.columnCount + (edit.kind === 'insert' ? edit.count : -edit.count)),
      );
    }
  }
  rewriteWorkbookReferences(next, sheet, edit);
  return { workbook: next, moved };
}

export function insertCells(
  workbook: SheetWorkbook,
  options: { sheetName?: string; range: string; shift: 'right' | 'down' },
): { workbook: SheetWorkbook; moved: number } {
  const range = requireRange(options.range);
  const edit: AxisEdit =
    options.shift === 'right'
      ? {
          axis: 'column',
          kind: 'insert',
          at: range.startColumn,
          count: range.endColumn - range.startColumn + 1,
          bandStart: range.startRow,
          bandEnd: range.endRow,
        }
      : {
          axis: 'row',
          kind: 'insert',
          at: range.startRow,
          count: range.endRow - range.startRow + 1,
          bandStart: range.startColumn,
          bandEnd: range.endColumn,
        };
  return applyEdit(workbook, options.sheetName, edit);
}

export function deleteCells(
  workbook: SheetWorkbook,
  options: { sheetName?: string; range: string; shift: 'left' | 'up' },
): { workbook: SheetWorkbook; moved: number } {
  const range = requireRange(options.range);
  const edit: AxisEdit =
    options.shift === 'left'
      ? {
          axis: 'column',
          kind: 'delete',
          at: range.startColumn,
          count: range.endColumn - range.startColumn + 1,
          bandStart: range.startRow,
          bandEnd: range.endRow,
        }
      : {
          axis: 'row',
          kind: 'delete',
          at: range.startRow,
          count: range.endRow - range.startRow + 1,
          bandStart: range.startColumn,
          bandEnd: range.endColumn,
        };
  return applyEdit(workbook, options.sheetName, edit);
}

export function insertRows(
  workbook: SheetWorkbook,
  options: { sheetName?: string; range: string },
): { workbook: SheetWorkbook; moved: number } {
  const range = requireRange(options.range);
  return applyEdit(workbook, options.sheetName, {
    axis: 'row',
    kind: 'insert',
    at: range.startRow,
    count: range.endRow - range.startRow + 1,
  });
}

export function deleteRows(
  workbook: SheetWorkbook,
  options: { sheetName?: string; range: string },
): { workbook: SheetWorkbook; moved: number } {
  const range = requireRange(options.range);
  return applyEdit(workbook, options.sheetName, {
    axis: 'row',
    kind: 'delete',
    at: range.startRow,
    count: range.endRow - range.startRow + 1,
  });
}

export function insertColumns(
  workbook: SheetWorkbook,
  options: { sheetName?: string; range: string },
): { workbook: SheetWorkbook; moved: number } {
  const range = requireRange(options.range);
  return applyEdit(workbook, options.sheetName, {
    axis: 'column',
    kind: 'insert',
    at: range.startColumn,
    count: range.endColumn - range.startColumn + 1,
  });
}

export function deleteColumns(
  workbook: SheetWorkbook,
  options: { sheetName?: string; range: string },
): { workbook: SheetWorkbook; moved: number } {
  const range = requireRange(options.range);
  return applyEdit(workbook, options.sheetName, {
    axis: 'column',
    kind: 'delete',
    at: range.startColumn,
    count: range.endColumn - range.startColumn + 1,
  });
}

/* ------------------------------------------------------------------ */
/* Clear, dimensions, hide                                             */
/* ------------------------------------------------------------------ */

export type SheetClearMode = 'all' | 'formats' | 'contents';

export function clearRange(
  workbook: SheetWorkbook,
  options: { sheetName?: string; range: string; mode: SheetClearMode },
): { workbook: SheetWorkbook; cleared: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const range = requireRange(options.range);
  let cleared = 0;
  for (let row = range.startRow; row <= range.endRow; row++) {
    const cols = sheet.cellData[String(row)];
    if (!cols) continue;
    for (let column = range.startColumn; column <= range.endColumn; column++) {
      const cell = cols[String(column)];
      if (!cell) continue;
      cleared += 1;
      if (options.mode === 'all') delete cols[String(column)];
      else if (options.mode === 'formats') delete cell.s;
      else {
        delete cell.v;
        delete cell.f;
        delete cell.t;
        if (!cell.s) delete cols[String(column)];
      }
    }
    if (Object.keys(cols).length === 0) delete sheet.cellData[String(row)];
  }
  if (options.mode === 'all') {
    sheet.mergeData = sheet.mergeData.filter(
      (merge) =>
        merge.endRow < range.startRow ||
        merge.startRow > range.endRow ||
        merge.endColumn < range.startColumn ||
        merge.startColumn > range.endColumn,
    );
  }
  return { workbook: next, cleared };
}

function displayText(cell: SheetCell | undefined): string {
  if (!cell || cell.v === undefined || cell.v === null) return '';
  return String(cell.v);
}

/** Row height in points; omit height for AutoFit. Stored as px. */
export function setRowHeight(
  workbook: SheetWorkbook,
  options: { sheetName?: string; range: string; height?: number },
): { workbook: SheetWorkbook; rows: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const range = requireRange(options.range);
  let rows = 0;
  for (let row = range.startRow; row <= range.endRow; row++) {
    let points = options.height;
    if (points === undefined) {
      // AutoFit: wrapped line count against current column widths.
      let lines = 1;
      const cols = sheet.cellData[String(row)] ?? {};
      for (const [colKey, cell] of Object.entries(cols)) {
        const text = displayText(cell);
        if (!text) continue;
        const widthPx = sheet.columnData[colKey]?.w ?? 64;
        const charsPerLine = Math.max(1, Math.floor(widthPx / 7));
        const wrapped = text
          .split('\n')
          .reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / charsPerLine)), 0);
        lines = Math.max(lines, wrapped);
      }
      points = Math.min(409.5, Math.max(15, lines * 15));
    }
    const clamped = Math.min(409.5, Math.max(0, points));
    sheet.rowData[String(row)] = {
      ...sheet.rowData[String(row)],
      h: Math.round(clamped * 1.333),
    };
    rows += 1;
  }
  return { workbook: next, rows };
}

/** Column width in Excel units; omit width for AutoFit. Stored as px. */
export function setColumnWidth(
  workbook: SheetWorkbook,
  options: { sheetName?: string; range: string; width?: number },
): { workbook: SheetWorkbook; columns: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const range = requireRange(options.range);
  let columns = 0;
  for (let column = range.startColumn; column <= range.endColumn; column++) {
    let units = options.width;
    if (units === undefined) {
      let longest = 0;
      for (const cols of Object.values(sheet.cellData)) {
        for (const line of displayText(cols[String(column)]).split('\n')) {
          longest = Math.max(longest, line.length);
        }
      }
      units = Math.min(255, Math.max(2, longest + 2));
    }
    const clamped = Math.min(255, Math.max(0, units));
    sheet.columnData[String(column)] = {
      ...sheet.columnData[String(column)],
      w: Math.round(clamped * 7),
    };
    columns += 1;
  }
  return { workbook: next, columns };
}

export function setHidden(
  workbook: SheetWorkbook,
  options: { sheetName?: string; range: string; axis: 'rows' | 'columns'; hidden: boolean },
): { workbook: SheetWorkbook; changed: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const range = requireRange(options.range);
  let changed = 0;
  if (options.axis === 'rows') {
    for (let row = range.startRow; row <= range.endRow; row++) {
      sheet.rowData[String(row)] = { ...sheet.rowData[String(row)], hd: options.hidden ? 1 : 0 };
      changed += 1;
    }
  } else {
    for (let column = range.startColumn; column <= range.endColumn; column++) {
      sheet.columnData[String(column)] = {
        ...sheet.columnData[String(column)],
        hd: options.hidden ? 1 : 0,
      };
      changed += 1;
    }
  }
  return { workbook: next, changed };
}

/* ------------------------------------------------------------------ */
/* Sheet operations                                                    */
/* ------------------------------------------------------------------ */

function blankSheet(id: string, name: string): SheetWorksheet {
  return {
    id,
    name,
    rowCount: 1000,
    columnCount: 26,
    cellData: {},
    mergeData: [],
    rowData: {},
    columnData: {},
    conditionalFormats: [],
    dataValidations: [],
  };
}

function newSheetId(workbook: SheetWorkbook): string {
  let id = `sheet-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
  while (workbook.sheets[id]) id = `${id}-x`;
  return id;
}

export function insertSheet(
  workbook: SheetWorkbook,
  options: { name?: string; position?: 'before' | 'after'; sheetName?: string },
): { workbook: SheetWorkbook; sheetName: string } {
  const next = clone(workbook);
  if (next.sheetOrder.length >= 256) throw new Error('Workbook sheet limit reached');
  const name = options.name
    ? (() => {
        const error = sheetNameError(next, options.name as string);
        if (error) throw new Error(error);
        return (options.name as string).trim();
      })()
    : uniqueSheetName(next, 'Sheet');
  const id = newSheetId(next);
  next.sheets[id] = blankSheet(id, name);
  const anchor = options.sheetName ? requireSheet(next, options.sheetName) : undefined;
  const anchorIndex = anchor ? next.sheetOrder.indexOf(anchor.id) : next.sheetOrder.length - 1;
  const insertAt = options.position === 'before' ? anchorIndex : anchorIndex + 1;
  next.sheetOrder.splice(insertAt, 0, id);
  return { workbook: next, sheetName: name };
}

export function deleteSheet(
  workbook: SheetWorkbook,
  options: { sheetName: string },
): { workbook: SheetWorkbook; deleted: string } {
  const next = clone(workbook);
  const sheet = requireSheet(next, options.sheetName);
  if (next.sheetOrder.length <= 1) throw new Error('A workbook must contain at least one sheet');
  const visible = Object.values(next.sheets).filter((s) => !s.hidden);
  if (visible.length <= 1 && !sheet.hidden) {
    throw new Error('A workbook must contain at least one visible sheet');
  }
  // References to the deleted sheet become #REF!.
  const edit: AxisEdit = { axis: 'row', kind: 'delete', at: 0, count: MAX_ROWS };
  for (const other of Object.values(next.sheets)) {
    if (other.id === sheet.id) continue;
    for (const cols of Object.values(other.cellData)) {
      for (const cell of Object.values(cols)) {
        if (cell.f) cell.f = rewriteFormulaForEdit(cell.f, other.name, sheet.name, edit);
      }
    }
  }
  next.definedNames = next.definedNames
    .filter((defined) => defined.scopeSheetId !== sheet.id)
    .map((defined) => ({
      ...defined,
      refersTo: rewriteFormulaForEdit(defined.refersTo, '', sheet.name, edit),
    }));
  delete next.sheets[sheet.id];
  next.sheetOrder = next.sheetOrder.filter((id) => id !== sheet.id);
  return { workbook: next, deleted: sheet.name };
}

export function renameSheet(
  workbook: SheetWorkbook,
  options: { sheetName: string; newName: string },
): { workbook: SheetWorkbook; sheetName: string } {
  const next = clone(workbook);
  const sheet = requireSheet(next, options.sheetName);
  const error = sheetNameError(next, options.newName, sheet.id);
  if (error) throw new Error(error);
  const oldName = sheet.name;
  const newName = options.newName.trim();
  sheet.name = newName;
  const renameIn = (formula: string, currentSheet: string): string => {
    let out = '';
    let i = 0;
    while (i < formula.length) {
      const ch = formula[i] as string;
      if (ch === '"') {
        const end = formula.indexOf('"', i + 1);
        const stop = end === -1 ? formula.length : end + 1;
        out += formula.slice(i, stop);
        i = stop;
        continue;
      }
      const before = i === 0 ? '' : (formula[i - 1] as string);
      const match = /[A-Za-z0-9_.:]/.test(before) ? null : REF_PATTERN.exec(formula.slice(i));
      if (match && (match[1] !== undefined || match[2] !== undefined)) {
        const target =
          (match[1] as string | undefined)?.replace(/''/g, "'") ?? (match[2] as string);
        if (target.toLowerCase() === oldName.toLowerCase()) {
          const rest = match[0].slice(match[0].indexOf('!') + 1);
          out += `${quoteSheetName(newName)}!${rest}`;
          i += match[0].length;
          continue;
        }
      }
      void currentSheet;
      out += ch;
      i += 1;
    }
    return out;
  };
  for (const other of Object.values(next.sheets)) {
    for (const cols of Object.values(other.cellData)) {
      for (const cell of Object.values(cols)) {
        if (cell.f) cell.f = renameIn(cell.f, other.name);
      }
    }
  }
  for (const defined of next.definedNames) {
    defined.refersTo = renameIn(defined.refersTo, '');
  }
  return { workbook: next, sheetName: newName };
}

export function moveSheet(
  workbook: SheetWorkbook,
  options: { sheetName: string; toIndex: number },
): { workbook: SheetWorkbook; index: number } {
  const next = clone(workbook);
  const sheet = requireSheet(next, options.sheetName);
  const from = next.sheetOrder.indexOf(sheet.id);
  const to = Math.min(next.sheetOrder.length - 1, Math.max(0, Math.trunc(options.toIndex)));
  next.sheetOrder.splice(from, 1);
  next.sheetOrder.splice(to, 0, sheet.id);
  return { workbook: next, index: to };
}

export function copySheet(
  workbook: SheetWorkbook,
  options: { sheetName: string; newName?: string },
): { workbook: SheetWorkbook; sheetName: string } {
  const next = clone(workbook);
  const source = requireSheet(next, options.sheetName);
  if (next.sheetOrder.length >= 256) throw new Error('Workbook sheet limit reached');
  const name = options.newName
    ? (() => {
        const error = sheetNameError(next, options.newName as string);
        if (error) throw new Error(error);
        return (options.newName as string).trim();
      })()
    : uniqueSheetName(next, source.name);
  const id = newSheetId(next);
  const copy = structuredClone(source);
  copy.id = id;
  copy.name = name;
  // Self-references in the copy point at the copy, as in Excel.
  if (name !== source.name) {
    for (const cols of Object.values(copy.cellData)) {
      for (const cell of Object.values(cols)) {
        if (!cell.f) continue;
        cell.f = cell.f.replace(
          new RegExp(
            `(?:'${source.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "''")}'|${source.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})!`,
            'gi',
          ),
          `${quoteSheetName(name)}!`,
        );
      }
    }
  }
  next.sheets[id] = copy;
  next.sheetOrder.splice(next.sheetOrder.indexOf(source.id) + 1, 0, id);
  // Scoped defined names follow the copy.
  for (const defined of [...next.definedNames]) {
    if (defined.scopeSheetId === source.id) {
      next.definedNames.push({ ...defined, scopeSheetId: id });
    }
  }
  return { workbook: next, sheetName: name };
}

export function setSheetTabColor(
  workbook: SheetWorkbook,
  options: { sheetName: string; color?: string },
): { workbook: SheetWorkbook; sheetName: string } {
  const next = clone(workbook);
  const sheet = requireSheet(next, options.sheetName);
  if (options.color === undefined || options.color === '') delete sheet.tabColor;
  else {
    if (!/^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(options.color)) {
      throw new Error(`Invalid tab colour: ${options.color}`);
    }
    sheet.tabColor = options.color;
  }
  return { workbook: next, sheetName: sheet.name };
}

export function setSheetHidden(
  workbook: SheetWorkbook,
  options: { sheetName: string; state: 'visible' | 'hidden' | 'veryHidden' },
): { workbook: SheetWorkbook; sheetName: string } {
  const next = clone(workbook);
  const sheet = requireSheet(next, options.sheetName);
  if (options.state !== 'visible') {
    const visible = Object.values(next.sheets).filter((s) => !s.hidden && s.id !== sheet.id);
    if (visible.length === 0) {
      throw new Error('A workbook must contain at least one visible sheet');
    }
  }
  sheet.hidden = options.state === 'visible' ? 0 : options.state === 'hidden' ? 1 : 2;
  return { workbook: next, sheetName: sheet.name };
}

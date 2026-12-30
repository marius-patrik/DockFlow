import { parseA1Range } from './parse-a1-range';
import type { SheetRange } from './sheet-a1-range';
import {
  columnLetters,
  type SheetCell,
  type SheetWorkbook,
  type SheetWorksheet,
} from './sheet-model';

/**
 * Home Clipboard + Fill + AutoSum engine (.agents/notes/requirements/sheet-clipboard.md).
 * Pure functions over SheetWorkbook; procedures run them server-side.
 */

export interface SheetClipboardPayload {
  sourceSheet: string;
  sourceRange: string;
  rows: number;
  columns: number;
  cells: { row: number; column: number; cell: SheetCell }[];
}

export type SheetPasteMode =
  | 'all'
  | 'formulas'
  | 'values'
  | 'formats'
  | 'formulasAndNumberFormats'
  | 'valuesAndNumberFormats'
  | 'allExceptBorders'
  | 'link';

export type SheetPasteOperation = 'none' | 'add' | 'subtract' | 'multiply' | 'divide';

function clone(workbook: SheetWorkbook): SheetWorkbook {
  return structuredClone(workbook);
}

function pickSheet(workbook: SheetWorkbook, sheetName?: string | undefined): SheetWorksheet {
  const sheet =
    (sheetName && Object.values(workbook.sheets).find((s) => s.name === sheetName)) ||
    workbook.sheets[workbook.sheetOrder[0] as string];
  if (!sheet) throw new Error('Workbook has no sheets');
  return sheet;
}

function cellAt(sheet: SheetWorksheet, row: number, column: number): SheetCell | undefined {
  return sheet.cellData[String(row)]?.[String(column)];
}

function setCell(sheet: SheetWorksheet, row: number, column: number, cell: SheetCell | undefined) {
  if (cell === undefined) {
    const rowData = sheet.cellData[String(row)];
    if (rowData) {
      delete rowData[String(column)];
      if (Object.keys(rowData).length === 0) delete sheet.cellData[String(row)];
    }
    return;
  }
  sheet.cellData[String(row)] ??= {};
  (sheet.cellData[String(row)] as Record<string, SheetCell>)[String(column)] = cell;
}

function requireRange(text: string): SheetRange {
  const range = parseA1Range(text);
  if (!range) throw new Error(`Invalid range: ${text}`);
  if (range.endRow - range.startRow > 100_000 || range.endColumn - range.startColumn > 16_383) {
    throw new Error(`Range too large: ${text}`);
  }
  return range;
}

function isBlank(cell: SheetCell | undefined): boolean {
  return !cell || (cell.v === undefined && !cell.f && !cell.s);
}

/**
 * Shift relative A1 references in a formula by a row/column delta.
 * `$` anchors hold; quoted strings, sheet prefixes and function names
 * are left alone.
 */
export function shiftFormula(formula: string, rowDelta: number, columnDelta: number): string {
  if (rowDelta === 0 && columnDelta === 0) return formula;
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
    const match = /^(\$?)([A-Za-z]{1,3})(\$?)(\d+)/.exec(formula.slice(i));
    const before = i === 0 ? '' : (formula[i - 1] as string);
    if (match && !/[A-Za-z0-9_.]/.test(before)) {
      const after = formula[i + match[0].length] ?? '';
      if (after !== '(') {
        const col = match[2] as string;
        const row = Number(match[4]);
        let colIndex = 0;
        for (const c of col.toUpperCase()) colIndex = colIndex * 26 + (c.charCodeAt(0) - 64);
        colIndex -= 1;
        const newCol = match[1] === '$' ? colIndex : colIndex + columnDelta;
        const newRow = match[3] === '$' ? row : row + rowDelta;
        out +=
          newCol < 0 || newRow < 1
            ? '#REF!'
            : `${match[1]}${columnLetters(newCol)}${match[3]}${newRow}`;
        i += match[0].length;
        continue;
      }
    }
    out += ch;
    i += 1;
  }
  return out;
}

export function copyCells(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string },
): { payload: SheetClipboardPayload } {
  const sheet = pickSheet(workbook, options.sheetName);
  const range = requireRange(options.range);
  const cells: SheetClipboardPayload['cells'] = [];
  for (let row = range.startRow; row <= range.endRow; row++) {
    for (let column = range.startColumn; column <= range.endColumn; column++) {
      const cell = cellAt(sheet, row, column);
      if (!isBlank(cell)) {
        cells.push({
          row: row - range.startRow,
          column: column - range.startColumn,
          cell: structuredClone(cell as SheetCell),
        });
      }
    }
  }
  return {
    payload: {
      sourceSheet: sheet.name,
      sourceRange: options.range,
      rows: range.endRow - range.startRow + 1,
      columns: range.endColumn - range.startColumn + 1,
      cells,
    },
  };
}

function resolveStyle(
  workbook: SheetWorkbook,
  cell: SheetCell,
): Record<string, unknown> | undefined {
  if (!cell.s) return undefined;
  if (typeof cell.s === 'object') return structuredClone(cell.s);
  const style = workbook.styles[cell.s];
  return style && typeof style === 'object'
    ? structuredClone(style as Record<string, unknown>)
    : undefined;
}

function numberFormatStyle(
  workbook: SheetWorkbook,
  cell: SheetCell,
): Record<string, unknown> | undefined {
  const style = resolveStyle(workbook, cell);
  return style?.n ? { n: style.n } : undefined;
}

function styleExceptBorders(
  workbook: SheetWorkbook,
  cell: SheetCell,
): Record<string, unknown> | undefined {
  const style = resolveStyle(workbook, cell);
  if (!style) return undefined;
  delete style.bd;
  return Object.keys(style).length > 0 ? style : undefined;
}

function quoteSheetName(name: string): string {
  return /^[A-Za-z_][A-Za-z0-9_.]*$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`;
}

export function pasteCells(
  workbook: SheetWorkbook,
  options: {
    payload: SheetClipboardPayload;
    sheetName?: string | undefined;
    destination: string;
    mode?: SheetPasteMode | undefined;
    operation?: SheetPasteOperation | undefined;
    skipBlanks?: boolean | undefined;
    transpose?: boolean | undefined;
  },
): { workbook: SheetWorkbook; pasted: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const dest = requireRange(options.destination);
  const mode = options.mode ?? 'all';
  const operation = options.operation ?? 'none';
  const { payload } = options;
  const source = parseA1Range(payload.sourceRange);
  const sourceRow = source?.startRow ?? 0;
  const sourceColumn = source?.startColumn ?? 0;
  const byOffset = new Map(payload.cells.map((c) => [`${c.row},${c.column}`, c.cell]));
  const rows = options.transpose ? payload.columns : payload.rows;
  const columns = options.transpose ? payload.rows : payload.columns;
  let pasted = 0;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns; c++) {
      const src = byOffset.get(options.transpose ? `${c},${r}` : `${r},${c}`);
      const targetRow = dest.startRow + r;
      const targetColumn = dest.startColumn + c;
      if (!src || isBlank(src)) {
        if (!options.skipBlanks && mode === 'all' && operation === 'none') {
          setCell(sheet, targetRow, targetColumn, undefined);
        }
        continue;
      }
      const existing = cellAt(sheet, targetRow, targetColumn);
      const rowDelta = targetRow - (sourceRow + (options.transpose ? c : r));
      const columnDelta = targetColumn - (sourceColumn + (options.transpose ? r : c));
      let cell: SheetCell | undefined;

      if (mode === 'link') {
        const ref = `${quoteSheetName(payload.sourceSheet)}!$${columnLetters(sourceColumn + (options.transpose ? r : c))}$${sourceRow + (options.transpose ? c : r) + 1}`;
        cell = { f: `=${ref}` };
      } else if (mode === 'formats') {
        cell = { ...existing, s: src.s };
        if (!cell.s) delete cell.s;
      } else if (mode === 'values' || mode === 'valuesAndNumberFormats') {
        cell = { v: src.v, t: src.t };
        if (mode === 'valuesAndNumberFormats') {
          const style = numberFormatStyle(next, src);
          if (style) cell.s = style;
        }
      } else {
        cell = structuredClone(src);
        if (cell.f) cell.f = shiftFormula(cell.f, rowDelta, columnDelta);
        if (mode === 'formulasAndNumberFormats') {
          const style = numberFormatStyle(next, src);
          if (style) cell.s = style;
          else delete cell.s;
        }
        if (mode === 'allExceptBorders') {
          const style = styleExceptBorders(next, src);
          if (style) cell.s = style;
          else delete cell.s;
        }
      }

      if (operation !== 'none') {
        const sourceValue = typeof src.v === 'number' ? src.v : undefined;
        if (sourceValue === undefined) continue;
        const destValue = typeof existing?.v === 'number' ? existing.v : 0;
        const value =
          operation === 'add'
            ? destValue + sourceValue
            : operation === 'subtract'
              ? destValue - sourceValue
              : operation === 'multiply'
                ? destValue * sourceValue
                : sourceValue === 0
                  ? '#DIV/0!'
                  : destValue / sourceValue;
        cell = { ...existing, v: value, t: typeof value === 'number' ? 2 : 1 };
        delete cell.f;
      }

      setCell(sheet, targetRow, targetColumn, cell);
      pasted += 1;
    }
  }
  return { workbook: next, pasted };
}

export function cutCells(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    range: string;
    destinationSheet?: string | undefined;
    destination: string;
  },
): { workbook: SheetWorkbook; moved: number } {
  const { payload } = copyCells(workbook, options);
  const range = requireRange(options.range);
  const cleared = clone(workbook);
  const sourceSheet = pickSheet(cleared, options.sheetName);
  for (let row = range.startRow; row <= range.endRow; row++) {
    for (let column = range.startColumn; column <= range.endColumn; column++) {
      setCell(sourceSheet, row, column, undefined);
    }
  }
  const { workbook: next, pasted } = pasteCells(cleared, {
    payload,
    sheetName: options.destinationSheet ?? options.sheetName,
    destination: options.destination,
    mode: 'all',
  });
  return { workbook: next, moved: pasted };
}

export type SheetFillDirection = 'down' | 'right' | 'up' | 'left';

export function fillRange(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; direction: SheetFillDirection },
): { workbook: SheetWorkbook; filled: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const range = requireRange(options.range);
  let filled = 0;
  const copy = (fromRow: number, fromColumn: number, toRow: number, toColumn: number) => {
    const src = cellAt(sheet, fromRow, fromColumn);
    if (isBlank(src)) {
      setCell(sheet, toRow, toColumn, undefined);
      return;
    }
    const cell = structuredClone(src as SheetCell);
    if (cell.f) cell.f = shiftFormula(cell.f, toRow - fromRow, toColumn - fromColumn);
    setCell(sheet, toRow, toColumn, cell);
    filled += 1;
  };
  if (options.direction === 'down' || options.direction === 'up') {
    const sourceRow = options.direction === 'down' ? range.startRow : range.endRow;
    for (let row = range.startRow; row <= range.endRow; row++) {
      if (row === sourceRow) continue;
      for (let column = range.startColumn; column <= range.endColumn; column++) {
        copy(sourceRow, column, row, column);
      }
    }
  } else {
    const sourceColumn = options.direction === 'right' ? range.startColumn : range.endColumn;
    for (let column = range.startColumn; column <= range.endColumn; column++) {
      if (column === sourceColumn) continue;
      for (let row = range.startRow; row <= range.endRow; row++) {
        copy(row, sourceColumn, row, column);
      }
    }
  }
  return { workbook: next, filled };
}

export type SheetSeriesType = 'linear' | 'growth' | 'date';
export type SheetSeriesDateUnit = 'day' | 'weekday' | 'month' | 'year';

/** Excel 1900 date system serial for a UTC date. */
function dateToSerial(date: Date): number {
  const epoch = Date.UTC(1899, 11, 30);
  return Math.round((date.getTime() - epoch) / 86_400_000);
}

function serialToDate(serial: number): Date {
  return new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000);
}

function addDateUnit(serial: number, unit: SheetSeriesDateUnit, step: number): number {
  const date = serialToDate(serial);
  if (unit === 'day') return serial + step;
  if (unit === 'weekday') {
    let remaining = Math.abs(step);
    const direction = step < 0 ? -1 : 1;
    let current = serial;
    while (remaining > 0) {
      current += direction;
      const day = serialToDate(current).getUTCDay();
      if (day !== 0 && day !== 6) remaining -= 1;
    }
    return current;
  }
  if (unit === 'month') date.setUTCMonth(date.getUTCMonth() + step);
  else date.setUTCFullYear(date.getUTCFullYear() + step);
  return dateToSerial(date);
}

export function seriesFill(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    range: string;
    type: SheetSeriesType;
    step?: number | undefined;
    stop?: number | undefined;
    dateUnit?: SheetSeriesDateUnit | undefined;
  },
): { workbook: SheetWorkbook; filled: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const range = requireRange(options.range);
  const step = options.step ?? 1;
  const vertical = range.endRow - range.startRow >= range.endColumn - range.startColumn;
  const length = vertical
    ? range.endRow - range.startRow + 1
    : range.endColumn - range.startColumn + 1;
  const at = (index: number) =>
    vertical
      ? { row: range.startRow + index, column: range.startColumn }
      : { row: range.startRow, column: range.startColumn + index };
  const first = at(0);
  const startCell = cellAt(sheet, first.row, first.column);
  if (typeof startCell?.v !== 'number') {
    throw new Error('Series start cell must contain a number');
  }
  let value = startCell.v;
  let filled = 0;
  for (let index = 1; index < length; index++) {
    value =
      options.type === 'linear'
        ? startCell.v + step * index
        : options.type === 'growth'
          ? startCell.v * step ** index
          : addDateUnit(value, options.dateUnit ?? 'day', step);
    if (options.stop !== undefined && (step >= 0 ? value > options.stop : value < options.stop)) {
      break;
    }
    const target = at(index);
    const cell: SheetCell = { v: value, t: 2 };
    if (options.type === 'date') {
      const style = numberFormatStyle(next, startCell);
      cell.s = style ?? { n: { pattern: 'yyyy-mm-dd' } };
    } else if (startCell.s) {
      cell.s = structuredClone(startCell.s);
    }
    setCell(sheet, target.row, target.column, cell);
    filled += 1;
  }
  return { workbook: next, filled };
}

export type SheetAutoSumFunction = 'SUM' | 'AVERAGE' | 'COUNT' | 'MAX' | 'MIN';

export function autoSum(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    target: string;
    fn?: SheetAutoSumFunction | undefined;
  },
): { workbook: SheetWorkbook; formula: string; range: string } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const target = requireRange(options.target);
  const row = target.startRow;
  const column = target.startColumn;
  const isNumber = (r: number, c: number) => typeof cellAt(sheet, r, c)?.v === 'number';

  let start = row - 1;
  while (start >= 0 && isNumber(start, column)) start -= 1;
  let range: SheetRange | undefined;
  if (start < row - 1) {
    range = { startRow: start + 1, endRow: row - 1, startColumn: column, endColumn: column };
  } else {
    let left = column - 1;
    while (left >= 0 && isNumber(row, left)) left -= 1;
    if (left < column - 1) {
      range = { startRow: row, endRow: row, startColumn: left + 1, endColumn: column - 1 };
    }
  }
  if (!range) throw new Error('AutoSum found no numbers above or to the left');
  const ref = `${columnLetters(range.startColumn)}${range.startRow + 1}:${columnLetters(range.endColumn)}${range.endRow + 1}`;
  const formula = `=${options.fn ?? 'SUM'}(${ref})`;
  const existing = cellAt(sheet, row, column);
  setCell(sheet, row, column, { ...existing, f: formula });
  return { workbook: next, formula, range: ref };
}

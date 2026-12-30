import type { PartialUndefined } from './omit-undefined';
import { parseA1Range } from './parse-a1-range';
import type { SheetRange } from './sheet-a1-range';
import type { SheetWorkbook, SheetWorksheet } from './sheet-model';

/**
 * Home Font / Alignment / Number formatting engine (slice 11,
 * .agents/notes/requirements/sheet-format.md). Pure over SheetWorkbook; styles are
 * Univer IStyleData objects (flat ht/vt/tb), style ids resolve
 * through workbook.styles and patches write inline objects.
 */

export type SheetUnderline = 'none' | 'single' | 'double' | 'singleAccounting' | 'doubleAccounting';
export type SheetBorderPreset =
  | 'none'
  | 'bottom'
  | 'top'
  | 'left'
  | 'right'
  | 'all'
  | 'outside'
  | 'thickBox'
  | 'doubleBottom'
  | 'insideHorizontal'
  | 'insideVertical'
  | 'inside';
export type SheetBorderStyle =
  | 'thin'
  | 'hair'
  | 'dotted'
  | 'dashed'
  | 'dashDot'
  | 'dashDotDot'
  | 'double'
  | 'medium'
  | 'mediumDashed'
  | 'mediumDashDot'
  | 'mediumDashDotDot'
  | 'slantDashDot'
  | 'thick';

export interface SheetFormatPatch {
  fontFamily?: string | null | undefined;
  fontSize?: number | null | undefined;
  fontSizeDelta?: number | undefined;
  bold?: boolean | undefined;
  italic?: boolean | undefined;
  underline?: SheetUnderline | undefined;
  strikethrough?: boolean | undefined;
  baseline?: 'normal' | 'superscript' | 'subscript' | undefined;
  fontColor?: string | null | undefined;
  fillColor?: string | null | undefined;
  border?:
    | {
        preset?: SheetBorderPreset | undefined;
        style?: SheetBorderStyle | undefined;
        color?: string | undefined;
        edges?:
          | PartialUndefined<
              Record<'top' | 'right' | 'bottom' | 'left' | 'diagonalDown' | 'diagonalUp', boolean>
            >
          | undefined;
      }
    | undefined;
  horizontal?:
    | 'left'
    | 'center'
    | 'right'
    | 'justify'
    | 'distributed'
    | 'fill'
    | 'centerContinuous'
    | null
    | undefined;
  vertical?: 'top' | 'middle' | 'bottom' | 'justify' | 'distributed' | null | undefined;
  wrap?: boolean | undefined;
  shrinkToFit?: boolean | undefined;
  indent?: number | undefined;
  indentDelta?: number | undefined;
  orientation?: number | 'vertical' | null | undefined;
  textDirection?: 'ltr' | 'rtl' | null | undefined;
  numberFormat?: string | null | undefined;
  decimalsDelta?: number | undefined;
  clearFormats?: boolean | undefined;
}

const BORDER_STYLE_CODE: Record<SheetBorderStyle, number> = {
  thin: 1,
  hair: 2,
  dotted: 3,
  dashed: 4,
  dashDot: 5,
  dashDotDot: 6,
  double: 7,
  medium: 8,
  mediumDashed: 9,
  mediumDashDot: 10,
  mediumDashDotDot: 11,
  slantDashDot: 12,
  thick: 13,
};
const UNDERLINE_CODE: Record<Exclude<SheetUnderline, 'none'>, number> = {
  single: 12,
  double: 10,
  singleAccounting: 18,
  doubleAccounting: 19,
};
const HORIZONTAL_CODE: Record<string, number> = {
  left: 1,
  center: 2,
  right: 3,
  justify: 4,
  distributed: 6,
  // fill / centerContinuous have no Univer enum; stored as dockflow
  // extension keys below and round-trip through xlsx alignment names.
};
const VERTICAL_CODE: Record<string, number> = { top: 1, middle: 2, bottom: 3 };

export const SHEET_FONTS = [
  'Calibri',
  'Arial',
  'Helvetica',
  'Times New Roman',
  'Georgia',
  'Verdana',
  'Tahoma',
  'Trebuchet MS',
  'Courier New',
  'Consolas',
  'Segoe UI',
  'Cambria',
  'Garamond',
  'Comic Sans MS',
  'Impact',
  'Inter',
  'Roboto',
  'Open Sans',
];

export const SHEET_NUMBER_FORMATS: { id: string; label: string; pattern: string }[] = [
  { id: 'general', label: 'General', pattern: 'General' },
  { id: 'number', label: 'Number', pattern: '0.00' },
  { id: 'number0', label: 'Number (0 decimals)', pattern: '0' },
  { id: 'comma', label: 'Comma', pattern: '#,##0.00' },
  { id: 'currency', label: 'Currency', pattern: '"$"#,##0.00' },
  { id: 'currencyEur', label: 'Currency (EUR)', pattern: '#,##0.00 "€"' },
  {
    id: 'accounting',
    label: 'Accounting',
    pattern: '_("$"* #,##0.00_);_("$"* (#,##0.00);_("$"* "-"??_);_(@_)',
  },
  {
    id: 'accountingEur',
    label: 'Accounting (EUR)',
    pattern: '_(* #,##0.00 "€"_);_(* (#,##0.00) "€"_);_(* "-"?? "€"_);_(@_)',
  },
  { id: 'shortDate', label: 'Short Date', pattern: 'yyyy-mm-dd' },
  { id: 'longDate', label: 'Long Date', pattern: 'dddd, mmmm d, yyyy' },
  { id: 'time', label: 'Time', pattern: 'h:mm:ss' },
  { id: 'timeAmPm', label: 'Time (AM/PM)', pattern: 'h:mm:ss AM/PM' },
  { id: 'elapsed', label: 'Elapsed Time', pattern: '[h]:mm:ss' },
  { id: 'percent', label: 'Percentage', pattern: '0.00%' },
  { id: 'percent0', label: 'Percentage (0 decimals)', pattern: '0%' },
  { id: 'fraction', label: 'Fraction', pattern: '# ?/?' },
  { id: 'fraction2', label: 'Fraction (2 digits)', pattern: '# ??/??' },
  { id: 'scientific', label: 'Scientific', pattern: '0.00E+00' },
  { id: 'text', label: 'Text', pattern: '@' },
  { id: 'negativeParens', label: 'Negative (parentheses)', pattern: '#,##0.00;(#,##0.00)' },
  { id: 'negativeRed', label: 'Negative (red)', pattern: '#,##0.00;[Red]-#,##0.00' },
  {
    id: 'negativeRedParens',
    label: 'Negative (red parentheses)',
    pattern: '#,##0.00;[Red](#,##0.00)',
  },
  { id: 'zip', label: 'ZIP Code', pattern: '00000' },
  { id: 'phone', label: 'Phone Number', pattern: '[<=9999999]###-####;(###) ###-####' },
];

export function formatCatalogue() {
  return {
    fonts: SHEET_FONTS,
    numberFormats: SHEET_NUMBER_FORMATS,
    borderPresets: [
      'none',
      'bottom',
      'top',
      'left',
      'right',
      'all',
      'outside',
      'thickBox',
      'doubleBottom',
      'inside',
      'insideHorizontal',
      'insideVertical',
    ] as SheetBorderPreset[],
    borderStyles: Object.keys(BORDER_STYLE_CODE) as SheetBorderStyle[],
  };
}

function cloneWorkbook(workbook: SheetWorkbook): SheetWorkbook {
  return structuredClone(workbook);
}

function findSheet(workbook: SheetWorkbook, sheetName?: string | undefined): SheetWorksheet {
  const sheet = sheetName
    ? Object.values(workbook.sheets).find((s) => s.name === sheetName)
    : workbook.sheets[workbook.sheetOrder[0] as string];
  if (!sheet) throw new Error(`Sheet not found: ${sheetName ?? '(first)'}`);
  return sheet;
}

function resolveStyle(
  workbook: SheetWorkbook,
  cell: { s?: string | Record<string, unknown> | undefined } | undefined,
): Record<string, unknown> {
  if (!cell?.s) return {};
  if (typeof cell.s === 'string') {
    const found = workbook.styles[cell.s];
    return found && typeof found === 'object' ? { ...(found as Record<string, unknown>) } : {};
  }
  return { ...cell.s };
}

/**
 * Clamp whole-row/column ranges to the used extent (min 1 cell).
 * Ordinary finite ranges keep their full extent so formatting empty
 * cells works; only huge ranges (whole row/column) clamp.
 */
function clampRange(sheet: SheetWorksheet, range: SheetRange): SheetRange {
  const area = (range.endRow - range.startRow + 1) * (range.endColumn - range.startColumn + 1);
  if (area <= 100_000) return range;
  let maxRow = 0;
  let maxColumn = 0;
  for (const [rowKey, row] of Object.entries(sheet.cellData)) {
    maxRow = Math.max(maxRow, Number(rowKey));
    for (const columnKey of Object.keys(row)) maxColumn = Math.max(maxColumn, Number(columnKey));
  }
  return {
    startRow: range.startRow,
    startColumn: range.startColumn,
    endRow: Math.min(range.endRow, Math.max(maxRow, range.startRow)),
    endColumn: Math.min(range.endColumn, Math.max(maxColumn, range.startColumn)),
  };
}

function normalizeColor(color: string): string {
  const trimmed = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  throw new Error(`Invalid colour: ${color}`);
}

function patternFor(numberFormat: string): string {
  return SHEET_NUMBER_FORMATS.find((f) => f.id === numberFormat)?.pattern ?? numberFormat;
}

function adjustDecimals(pattern: string, delta: number): string {
  const match = /0\.(0+)/.exec(pattern);
  if (match) {
    const decimals = Math.max(0, Math.min(30, (match[1] as string).length + delta));
    const replacement = decimals === 0 ? '0' : `0.${'0'.repeat(decimals)}`;
    return pattern.replace(match[0], replacement);
  }
  if (delta > 0 && /(^|[^0-9])0([^0-9]|$)/.test(pattern)) {
    return pattern.replace(/(^|[^0-9])0([^0-9]|$)/, `$10.${'0'.repeat(delta)}$2`);
  }
  return pattern;
}

type BorderEdge = 't' | 'r' | 'b' | 'l' | 'tl_br' | 'bl_tr';

function applyBorder(
  style: Record<string, unknown>,
  border: NonNullable<SheetFormatPatch['border']>,
  row: number,
  column: number,
  range: SheetRange,
) {
  const code = BORDER_STYLE_CODE[border.style ?? 'thin'];
  const edge = { s: code, cl: { rgb: normalizeColor(border.color ?? '#000000') } };
  const thick = { s: BORDER_STYLE_CODE.thick, cl: edge.cl };
  const dbl = { s: BORDER_STYLE_CODE.double, cl: edge.cl };
  const current =
    style.bd && typeof style.bd === 'object' ? { ...(style.bd as Record<string, unknown>) } : {};
  const set = (key: BorderEdge, value: unknown) => {
    if (value === null) delete current[key];
    else current[key] = value;
  };
  const isTop = row === range.startRow;
  const isBottom = row === range.endRow;
  const isLeft = column === range.startColumn;
  const isRight = column === range.endColumn;
  switch (border.preset) {
    case 'none':
      for (const key of ['t', 'r', 'b', 'l', 'tl_br', 'bl_tr'] as BorderEdge[]) set(key, null);
      break;
    case 'bottom':
      if (isBottom) set('b', edge);
      break;
    case 'top':
      if (isTop) set('t', edge);
      break;
    case 'left':
      if (isLeft) set('l', edge);
      break;
    case 'right':
      if (isRight) set('r', edge);
      break;
    case 'all':
      set('t', edge);
      set('r', edge);
      set('b', edge);
      set('l', edge);
      break;
    case 'outside':
      if (isTop) set('t', edge);
      if (isBottom) set('b', edge);
      if (isLeft) set('l', edge);
      if (isRight) set('r', edge);
      break;
    case 'thickBox':
      if (isTop) set('t', thick);
      if (isBottom) set('b', thick);
      if (isLeft) set('l', thick);
      if (isRight) set('r', thick);
      break;
    case 'doubleBottom':
      if (isBottom) set('b', dbl);
      break;
    case 'inside':
    case 'insideHorizontal':
      if (!isBottom) set('b', edge);
      if (border.preset === 'inside' && !isRight) set('r', edge);
      break;
    case 'insideVertical':
      if (!isRight) set('r', edge);
      break;
    default:
      break;
  }
  if (border.edges) {
    const map: Record<string, BorderEdge> = {
      top: 't',
      right: 'r',
      bottom: 'b',
      left: 'l',
      diagonalDown: 'tl_br',
      diagonalUp: 'bl_tr',
    };
    for (const [name, on] of Object.entries(border.edges)) {
      const key = map[name];
      if (key) set(key, on ? edge : null);
    }
  }
  if (Object.keys(current).length) style.bd = current;
  else delete style.bd;
}

function patchStyle(
  style: Record<string, unknown>,
  format: SheetFormatPatch,
  row: number,
  column: number,
  range: SheetRange,
): Record<string, unknown> {
  if (format.clearFormats) return {};
  const next = { ...style };
  if (format.fontFamily !== undefined) {
    if (format.fontFamily === null) delete next.ff;
    else next.ff = format.fontFamily;
  }
  if (format.fontSize !== undefined) {
    if (format.fontSize === null) delete next.fs;
    else next.fs = Math.max(1, Math.min(409, format.fontSize));
  }
  if (format.fontSizeDelta) {
    const current = typeof next.fs === 'number' ? next.fs : 11;
    next.fs = Math.max(1, Math.min(409, current + format.fontSizeDelta));
  }
  if (format.bold !== undefined) next.bl = format.bold ? 1 : 0;
  if (format.italic !== undefined) next.it = format.italic ? 1 : 0;
  if (format.underline !== undefined) {
    if (format.underline === 'none') delete next.ul;
    else next.ul = { s: 1, t: UNDERLINE_CODE[format.underline] };
  }
  if (format.strikethrough !== undefined) {
    if (format.strikethrough) next.st = { s: 1 };
    else delete next.st;
  }
  if (format.baseline !== undefined) {
    next.va = { normal: 1, subscript: 2, superscript: 3 }[format.baseline];
  }
  if (format.fontColor !== undefined) {
    if (format.fontColor === null) delete next.cl;
    else next.cl = { rgb: normalizeColor(format.fontColor) };
  }
  if (format.fillColor !== undefined) {
    if (format.fillColor === null) delete next.bg;
    else next.bg = { rgb: normalizeColor(format.fillColor) };
  }
  if (format.border) applyBorder(next, format.border, row, column, range);
  if (format.horizontal !== undefined) {
    delete next.ht;
    delete next.dockflowHorizontal;
    if (format.horizontal === 'fill' || format.horizontal === 'centerContinuous') {
      next.dockflowHorizontal = format.horizontal;
    } else if (format.horizontal) {
      next.ht = HORIZONTAL_CODE[format.horizontal];
    }
  }
  if (format.vertical !== undefined) {
    delete next.vt;
    delete next.dockflowVertical;
    if (format.vertical === 'justify' || format.vertical === 'distributed') {
      next.dockflowVertical = format.vertical;
    } else if (format.vertical) {
      next.vt = VERTICAL_CODE[format.vertical];
    }
  }
  if (format.wrap !== undefined) next.tb = format.wrap ? 3 : 1;
  if (format.shrinkToFit !== undefined) next.stf = format.shrinkToFit ? 1 : 0;
  if (format.indent !== undefined || format.indentDelta) {
    const current = typeof next.dockflowIndent === 'number' ? next.dockflowIndent : 0;
    const value = Math.max(
      0,
      Math.min(250, (format.indent ?? current) + (format.indentDelta ?? 0)),
    );
    if (value === 0) delete next.dockflowIndent;
    else next.dockflowIndent = value;
  }
  if (format.orientation !== undefined) {
    if (format.orientation === null) delete next.tr;
    else if (format.orientation === 'vertical') next.tr = { a: 0, v: 1 };
    else next.tr = { a: Math.max(-90, Math.min(90, format.orientation)), v: 0 };
  }
  if (format.textDirection !== undefined) {
    if (format.textDirection === null) delete next.td;
    else next.td = format.textDirection === 'rtl' ? 2 : 1;
  }
  if (format.numberFormat !== undefined) {
    if (format.numberFormat === null) delete next.n;
    else next.n = { pattern: patternFor(format.numberFormat) };
  }
  if (format.decimalsDelta) {
    const current =
      next.n && typeof next.n === 'object'
        ? ((next.n as { pattern?: string }).pattern ?? 'General')
        : 'General';
    const base = current === 'General' ? '0.00' : current;
    next.n = { pattern: adjustDecimals(base, format.decimalsDelta) };
  }
  return next;
}

/** Resolve a cell's inline style object (style ids via workbook.styles). */
export function resolveCellStyle(
  workbook: SheetWorkbook,
  cell: { s?: string | Record<string, unknown> | undefined } | undefined,
): Record<string, unknown> {
  return resolveStyle(workbook, cell);
}

/** Apply a format patch to one resolved style object (single-cell range). */
export function patchCellStyleObject(
  style: Record<string, unknown>,
  format: SheetFormatPatch,
  row: number,
  column: number,
): Record<string, unknown> {
  const range = { startRow: row, startColumn: column, endRow: row, endColumn: column };
  return patchStyle(style, format, row, column, range);
}

export function applyCellFormat(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; format: SheetFormatPatch },
): { workbook: SheetWorkbook; formatted: number } {
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  const next = cloneWorkbook(workbook);
  const sheet = findSheet(next, options.sheetName);
  const range = clampRange(sheet, parsed);
  let formatted = 0;
  for (let row = range.startRow; row <= range.endRow; row++) {
    const rowKey = String(row);
    sheet.cellData[rowKey] ??= {};
    const rowData = sheet.cellData[rowKey] as Record<string, { s?: unknown }>;
    for (let column = range.startColumn; column <= range.endColumn; column++) {
      const columnKey = String(column);
      rowData[columnKey] ??= {};
      const cell = rowData[columnKey] as {
        s?: string | Record<string, unknown>;
        v?: unknown;
        f?: string;
        t?: number;
      };
      const style = patchStyle(resolveStyle(next, cell), options.format, row, column, range);
      if (Object.keys(style).length) cell.s = style;
      else delete cell.s;
      if (cell.v === undefined && !cell.f && !cell.s) delete rowData[columnKey];
      formatted++;
    }
    if (!Object.keys(rowData).length) delete sheet.cellData[rowKey];
  }
  return { workbook: next, formatted };
}

/**
 * Apply a format patch to an explicit cell list with per-cell border
 * semantics (named cell styles: each cell gets the style's edges).
 * Clones the workbook once.
 */
export function applyCellFormatToCells(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; cells: [number, number][]; format: SheetFormatPatch },
): { workbook: SheetWorkbook; formatted: number } {
  const next = cloneWorkbook(workbook);
  const sheet = findSheet(next, options.sheetName);
  let formatted = 0;
  for (const [row, column] of options.cells) {
    const rowKey = String(row);
    const columnKey = String(column);
    sheet.cellData[rowKey] ??= {};
    const rowData = sheet.cellData[rowKey] as Record<string, { s?: unknown }>;
    rowData[columnKey] ??= {};
    const cell = rowData[columnKey] as {
      s?: string | Record<string, unknown>;
      v?: unknown;
      f?: string;
      t?: number;
    };
    const single: SheetRange = {
      startRow: row,
      startColumn: column,
      endRow: row,
      endColumn: column,
    };
    const style = patchStyle(resolveStyle(next, cell), options.format, row, column, single);
    if (Object.keys(style).length) cell.s = style;
    else delete cell.s;
    if (cell.v === undefined && !cell.f && !cell.s) delete rowData[columnKey];
    formatted++;
  }
  for (const rowKey of Object.keys(sheet.cellData)) {
    if (!Object.keys(sheet.cellData[rowKey] as object).length) delete sheet.cellData[rowKey];
  }
  return { workbook: next, formatted };
}

export function mergeCells(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    range: string;
    mode?: 'center' | 'across' | 'cells' | undefined;
  },
): { workbook: SheetWorkbook; merged: number } {
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  if (parsed.startRow === parsed.endRow && parsed.startColumn === parsed.endColumn) {
    throw new Error('Merge needs at least two cells');
  }
  const next = cloneWorkbook(workbook);
  const sheet = findSheet(next, options.sheetName);
  const mode = options.mode ?? 'cells';
  const overlaps = (m: SheetRange) =>
    m.startRow <= parsed.endRow &&
    m.endRow >= parsed.startRow &&
    m.startColumn <= parsed.endColumn &&
    m.endColumn >= parsed.startColumn;
  sheet.mergeData = sheet.mergeData.filter((m) => !overlaps(m));
  const merges: SheetRange[] =
    mode === 'across'
      ? Array.from({ length: parsed.endRow - parsed.startRow + 1 }, (_, i) => ({
          startRow: parsed.startRow + i,
          endRow: parsed.startRow + i,
          startColumn: parsed.startColumn,
          endColumn: parsed.endColumn,
        }))
      : [parsed];
  // Excel keeps only the top-left value of each merge.
  for (const merge of merges) {
    for (let row = merge.startRow; row <= merge.endRow; row++) {
      for (let column = merge.startColumn; column <= merge.endColumn; column++) {
        if (row === merge.startRow && column === merge.startColumn) continue;
        const cell = sheet.cellData[String(row)]?.[String(column)];
        if (cell) {
          delete cell.v;
          delete cell.f;
          delete cell.t;
        }
      }
    }
    sheet.mergeData.push(merge);
  }
  if (mode === 'center') {
    const formatted = applyCellFormat(next, {
      sheetName: sheet.name,
      range: options.range,
      format: { horizontal: 'center', vertical: 'middle' },
    });
    return { workbook: formatted.workbook, merged: merges.length };
  }
  return { workbook: next, merged: merges.length };
}

export function unmergeCells(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string },
): { workbook: SheetWorkbook; unmerged: number } {
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  const next = cloneWorkbook(workbook);
  const sheet = findSheet(next, options.sheetName);
  const before = sheet.mergeData.length;
  sheet.mergeData = sheet.mergeData.filter(
    (m) =>
      !(
        m.startRow <= parsed.endRow &&
        m.endRow >= parsed.startRow &&
        m.startColumn <= parsed.endColumn &&
        m.endColumn >= parsed.startColumn
      ),
  );
  return { workbook: next, unmerged: before - sheet.mergeData.length };
}

/** Excel serial to Date (1900 system, fictitious 1900-02-29 = serial 60). */
function serialToDate(serial: number): Date {
  const days = serial >= 60 ? serial - 1 : serial;
  return new Date(Date.UTC(1899, 11, 31) + days * 86_400_000);
}

function formatFraction(value: number, maxDenominator: number): string {
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  const whole = Math.floor(abs);
  let bestNum = 0;
  let bestDen = 1;
  let bestError = Number.POSITIVE_INFINITY;
  for (let den = 1; den <= maxDenominator; den++) {
    const num = Math.round((abs - whole) * den);
    const error = Math.abs(abs - whole - num / den);
    if (error < bestError) {
      bestError = error;
      bestNum = num;
      bestDen = den;
    }
  }
  if (bestNum === 0) return `${sign}${whole}`;
  if (bestNum === bestDen) return `${sign}${whole + 1}`;
  return whole ? `${sign}${whole} ${bestNum}/${bestDen}` : `${sign}${bestNum}/${bestDen}`;
}

function groupThousands(text: string): string {
  const [int, ...rest] = text.split('.');
  const grouped = (int as string).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return rest.length ? `${grouped}.${rest.join('.')}` : grouped;
}

/**
 * Sample preview for a number-format pattern: the catalogue patterns
 * plus custom patterns built from the same tokens. Negative section
 * after ';' honoured ([Red] noted by prefix in preview text only via
 * parentheses/minus shape; colour itself is a rendering concern).
 */
export function previewNumberFormat(value: number | string, pattern: string): string {
  const resolved = patternFor(pattern);
  if (typeof value === 'string') return value;
  if (!Number.isFinite(value)) return String(value);
  const sections = resolved.split(';');
  let section = sections[0] as string;
  let magnitude = value;
  if (value < 0 && sections.length > 1) {
    section = sections[1] as string;
    magnitude = Math.abs(value);
  }
  const clean = section.replace(/\[Red\]/gi, '').trim();
  if (clean === 'General' || clean === '@') {
    return Number.isInteger(value) ? String(value) : String(Math.round(value * 1e10) / 1e10);
  }
  if (/^0+$/.test(clean)) return String(Math.round(magnitude)).padStart(clean.length, '0');
  if (clean.includes('[h]')) {
    const totalSeconds = Math.round(magnitude * 86_400);
    const h = Math.floor(totalSeconds / 3600);
    const m = Math.floor((totalSeconds % 3600) / 60);
    const s = totalSeconds % 60;
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  if (/(yyyy|mmmm|dddd)/.test(clean) || /^h:mm/.test(clean)) {
    const date = serialToDate(magnitude);
    const months = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const pad = (n: number) => String(n).padStart(2, '0');
    if (clean.startsWith('dddd')) {
      return `${days[date.getUTCDay()]}, ${months[date.getUTCMonth()]} ${date.getUTCDate()}, ${date.getUTCFullYear()}`;
    }
    if (clean.includes('yyyy')) {
      return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
    }
    const ampm = clean.includes('AM/PM');
    let hours = date.getUTCHours();
    const suffix = ampm ? (hours >= 12 ? ' PM' : ' AM') : '';
    if (ampm) hours = hours % 12 || 12;
    return `${hours}:${pad(date.getUTCMinutes())}:${pad(date.getUTCSeconds())}${suffix}`;
  }
  if (clean.includes('?/')) {
    const digits = (clean.split('/')[1] ?? '').replace(/[^?]/g, '').length || 1;
    const text = formatFraction(magnitude, 10 ** digits - 1);
    return value < 0 && sections.length === 1 ? `-${text}` : text;
  }
  if (/E\+00/i.test(clean)) {
    const decimals = (/0\.(0+)E/i.exec(clean)?.[1] ?? '').length;
    const text = magnitude.toExponential(decimals).replace('e', 'E');
    return value < 0 && sections.length === 1 ? `-${text}` : text;
  }
  const percent = clean.includes('%');
  const decimals = (/0\.(0+)/.exec(clean)?.[1] ?? '').length;
  const scaled = percent ? magnitude * 100 : magnitude;
  let number = scaled.toFixed(decimals);
  if (clean.includes(',')) number = groupThousands(number);
  const currency = /"([^"]*)"/.exec(clean)?.[1] ?? (clean.includes('€') ? '€' : '');
  const accounting = clean.startsWith('_(');
  let text: string;
  if (accounting) {
    const symbol = currency || '$';
    text =
      magnitude === 0 ? `${symbol} -` : value < 0 ? `${symbol} (${number})` : `${symbol} ${number}`;
    return text;
  }
  if (currency === '$') text = `$${number}`;
  else if (currency) text = `${number} ${currency}`;
  else text = number;
  if (percent) text = `${number}%`;
  if (value < 0) {
    if (sections.length > 1) return clean.includes('(') ? `(${text})` : `-${text}`;
    return `-${text}`;
  }
  return text;
}

/**
 * Tables full feature set (Word parity §14): table properties, style
 * gallery + style options, grid editing ops (insert/delete rows, columns
 * and cells with shift, merge/split cells, split table, multi-key sort,
 * distribute/AutoFit widths) and Word table formulas. Pure engine shared
 * by the editor table bar and the server `document.tables.*` procedures
 * (auto-MCP) — no tiptap imports, plain JSON. Contract:
 * .agents/notes/requirements/document-tables.md.
 */

import type { PartialUndefined } from '../omit-undefined';

export type TableAlignment = 'left' | 'center' | 'right';
export type TableDirection = 'ltr' | 'rtl';
export type CellVerticalAlign = 'top' | 'center' | 'bottom';
export type CellTextDirection = 'horizontal' | 'rotate90' | 'rotate270';

export interface TableStyleOptions {
  headerRow: boolean;
  totalRow: boolean;
  bandedRows: boolean;
  bandedColumns: boolean;
  firstColumn: boolean;
  lastColumn: boolean;
}

export interface TableProperties {
  alignment: TableAlignment;
  indentCm: number;
  textWrapping: 'none' | 'around';
  cellMarginsCm: { top: number; bottom: number; left: number; right: number };
  cellSpacingCm: number;
  altTitle: string;
  altDescription: string;
  direction: TableDirection;
  styleId: string;
  styleOptions: TableStyleOptions;
  repeatHeaderRows: boolean;
  allowRowBreakAcrossPages: boolean;
}

export interface TableStyle {
  id: string;
  headerShading: string | null;
  bandedShading: string | null;
  totalShading: string | null;
  firstColumnShading: string | null;
  headerBold: boolean;
  totalBold: boolean;
  borderColour: string;
  borderWidthPt: number;
}

export const TABLE_STYLES: TableStyle[] = [
  {
    id: 'plain',
    headerShading: null,
    bandedShading: null,
    totalShading: null,
    firstColumnShading: null,
    headerBold: true,
    totalBold: true,
    borderColour: '#bfbfbf',
    borderWidthPt: 0.5,
  },
  {
    id: 'grid',
    headerShading: null,
    bandedShading: null,
    totalShading: null,
    firstColumnShading: null,
    headerBold: false,
    totalBold: false,
    borderColour: '#000000',
    borderWidthPt: 0.5,
  },
  {
    id: 'light-shading',
    headerShading: '#4472c4',
    bandedShading: '#d9e2f3',
    totalShading: '#b4c6e7',
    firstColumnShading: '#d9e2f3',
    headerBold: true,
    totalBold: true,
    borderColour: '#ffffff',
    borderWidthPt: 1,
  },
  {
    id: 'light-grid-accent',
    headerShading: '#ddebf7',
    bandedShading: null,
    totalShading: '#ddebf7',
    firstColumnShading: null,
    headerBold: true,
    totalBold: true,
    borderColour: '#5b9bd5',
    borderWidthPt: 0.5,
  },
  {
    id: 'medium-shading',
    headerShading: '#2e75b6',
    bandedShading: '#bdd7ee',
    totalShading: '#9dc3e6',
    firstColumnShading: '#bdd7ee',
    headerBold: true,
    totalBold: true,
    borderColour: '#ffffff',
    borderWidthPt: 1,
  },
  {
    id: 'medium-grid',
    headerShading: '#8496b0',
    bandedShading: '#d6dce4',
    totalShading: '#aeb9ca',
    firstColumnShading: '#d6dce4',
    headerBold: true,
    totalBold: true,
    borderColour: '#44546a',
    borderWidthPt: 0.75,
  },
  {
    id: 'dark-list',
    headerShading: '#262626',
    bandedShading: '#e7e6e6',
    totalShading: '#bfbfbf',
    firstColumnShading: '#e7e6e6',
    headerBold: true,
    totalBold: true,
    borderColour: '#ffffff',
    borderWidthPt: 1,
  },
];

const DEFAULT_PROPERTIES: TableProperties = {
  alignment: 'left',
  indentCm: 0,
  textWrapping: 'none',
  cellMarginsCm: { top: 0, bottom: 0, left: 0.19, right: 0.19 },
  cellSpacingCm: 0,
  altTitle: '',
  altDescription: '',
  direction: 'ltr',
  styleId: 'plain',
  styleOptions: {
    headerRow: true,
    totalRow: false,
    bandedRows: true,
    bandedColumns: false,
    firstColumn: false,
    lastColumn: false,
  },
  repeatHeaderRows: false,
  allowRowBreakAcrossPages: true,
};

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/** Trust boundary for dialog / procedure input; junk repairs to defaults. */
export function normalizeTableProperties(
  input: PartialUndefined<TableProperties> | null | undefined,
): TableProperties {
  const margins = input?.cellMarginsCm;
  const options = input?.styleOptions;
  const styleId = TABLE_STYLES.some((style) => style.id === input?.styleId)
    ? (input?.styleId as string)
    : DEFAULT_PROPERTIES.styleId;
  return {
    alignment:
      input?.alignment === 'center' || input?.alignment === 'right' ? input.alignment : 'left',
    indentCm: clamp(input?.indentCm, 0, 10, 0),
    textWrapping: input?.textWrapping === 'around' ? 'around' : 'none',
    cellMarginsCm: {
      top: clamp(margins?.top, 0, 5, 0),
      bottom: clamp(margins?.bottom, 0, 5, 0),
      left: clamp(margins?.left, 0, 5, 0.19),
      right: clamp(margins?.right, 0, 5, 0.19),
    },
    cellSpacingCm: clamp(input?.cellSpacingCm, 0, 5, 0),
    altTitle: typeof input?.altTitle === 'string' ? input.altTitle.slice(0, 300) : '',
    altDescription:
      typeof input?.altDescription === 'string' ? input.altDescription.slice(0, 2000) : '',
    direction: input?.direction === 'rtl' ? 'rtl' : 'ltr',
    styleId,
    styleOptions: {
      headerRow: options?.headerRow !== false,
      totalRow: options?.totalRow === true,
      bandedRows: options?.bandedRows !== false,
      bandedColumns: options?.bandedColumns === true,
      firstColumn: options?.firstColumn === true,
      lastColumn: options?.lastColumn === true,
    },
    repeatHeaderRows: input?.repeatHeaderRows === true,
    allowRowBreakAcrossPages: input?.allowRowBreakAcrossPages !== false,
  };
}

export interface ResolvedCellStyle {
  shading: string | null;
  bold: boolean;
}

/** Per-cell shading/bold for a style + options over a rows×cols grid. */
export function resolveTableStyle(
  properties: TableProperties,
  rows: number,
  cols: number,
): ResolvedCellStyle[][] {
  const style = TABLE_STYLES.find((entry) => entry.id === properties.styleId) ?? TABLE_STYLES[0]!;
  const options = properties.styleOptions;
  return Array.from({ length: Math.max(0, rows) }, (_, row) =>
    Array.from({ length: Math.max(0, cols) }, (_, col) => {
      const isHeader = options.headerRow && row === 0;
      const isTotal = options.totalRow && row === rows - 1 && rows > 1;
      const isFirst = options.firstColumn && col === 0;
      const isLast = options.lastColumn && col === cols - 1 && cols > 1;
      let shading: string | null = null;
      if (options.bandedRows && row % 2 === 1) shading = style.bandedShading;
      if (options.bandedColumns && col % 2 === 1) shading = style.bandedShading ?? shading;
      if (isFirst || isLast) shading = style.firstColumnShading ?? shading;
      if (isTotal) shading = style.totalShading ?? shading;
      if (isHeader) shading = style.headerShading ?? shading;
      return {
        shading,
        bold: (isHeader && style.headerBold) || (isTotal && style.totalBold) || isFirst || isLast,
      };
    }),
  );
}

// ---------------------------------------------------------------- grid ops

export interface TableCellModel {
  text: string;
  colspan: number;
  rowspan: number;
  shading: string | null;
  verticalAlign: CellVerticalAlign;
  textDirection: CellTextDirection;
}

export function emptyCell(text = ''): TableCellModel {
  return {
    text,
    colspan: 1,
    rowspan: 1,
    shading: null,
    verticalAlign: 'top',
    textDirection: 'horizontal',
  };
}

export function normalizeGrid(input: unknown): TableCellModel[][] {
  if (!Array.isArray(input)) return [[emptyCell()]];
  const rows = input.slice(0, 200).map((row) =>
    (Array.isArray(row) ? row.slice(0, 63) : []).map((cell) => {
      if (typeof cell === 'string') return emptyCell(cell.slice(0, 10_000));
      const record = (cell ?? {}) as Partial<TableCellModel>;
      return {
        text: typeof record.text === 'string' ? record.text.slice(0, 10_000) : '',
        colspan: Math.round(clamp(record.colspan, 1, 63, 1)),
        rowspan: Math.round(clamp(record.rowspan, 1, 200, 1)),
        shading: typeof record.shading === 'string' ? record.shading.slice(0, 32) : null,
        verticalAlign:
          record.verticalAlign === 'center' || record.verticalAlign === 'bottom'
            ? record.verticalAlign
            : 'top',
        textDirection:
          record.textDirection === 'rotate90' || record.textDirection === 'rotate270'
            ? record.textDirection
            : 'horizontal',
      } satisfies TableCellModel;
    }),
  );
  const width = Math.max(1, ...rows.map((row) => row.length));
  for (const row of rows) while (row.length < width) row.push(emptyCell());
  return rows.length > 0 ? rows : [[emptyCell()]];
}

const cloneGrid = (grid: TableCellModel[][]) => grid.map((row) => row.map((cell) => ({ ...cell })));

export function insertRows(grid: TableCellModel[][], at: number, count = 1): TableCellModel[][] {
  const next = cloneGrid(grid);
  const index = Math.min(next.length, Math.max(0, at));
  const width = next[0]?.length ?? 1;
  for (let i = 0; i < Math.min(100, Math.max(1, count)); i += 1) {
    next.splice(
      index,
      0,
      Array.from({ length: width }, () => emptyCell()),
    );
  }
  return next;
}

export function insertColumns(grid: TableCellModel[][], at: number, count = 1): TableCellModel[][] {
  const next = cloneGrid(grid);
  const width = next[0]?.length ?? 1;
  const index = Math.min(width, Math.max(0, at));
  for (const row of next) {
    for (let i = 0; i < Math.min(63, Math.max(1, count)); i += 1) row.splice(index, 0, emptyCell());
  }
  return next;
}

export function deleteRows(grid: TableCellModel[][], at: number, count = 1): TableCellModel[][] {
  const next = cloneGrid(grid);
  next.splice(Math.max(0, at), Math.max(1, count));
  return next.length > 0 ? next : [[emptyCell()]];
}

export function deleteColumns(grid: TableCellModel[][], at: number, count = 1): TableCellModel[][] {
  const next = cloneGrid(grid);
  for (const row of next) {
    row.splice(Math.max(0, at), Math.max(1, count));
    if (row.length === 0) row.push(emptyCell());
  }
  return next;
}

/** Insert cells shifting existing cells right or down (Word Insert Cells). */
export function insertCells(
  grid: TableCellModel[][],
  row: number,
  col: number,
  shift: 'right' | 'down',
  count = 1,
): TableCellModel[][] {
  const next = cloneGrid(grid);
  const n = Math.min(63, Math.max(1, count));
  if (shift === 'right') {
    const target = next[Math.min(next.length - 1, Math.max(0, row))]!;
    for (let i = 0; i < n; i += 1) target.splice(Math.max(0, col), 0, emptyCell());
    const width = Math.max(...next.map((entry) => entry.length));
    for (const entry of next) while (entry.length < width) entry.push(emptyCell());
  } else {
    const width = next[0]?.length ?? 1;
    for (let i = 0; i < n; i += 1) {
      const fresh = Array.from({ length: width }, () => emptyCell());
      const source = next[Math.min(next.length - 1, Math.max(0, row))]!;
      for (let c = 0; c < width; c += 1)
        if (c !== col) fresh[c] = { ...(source[c] ?? emptyCell()) };
      next.splice(Math.max(0, row), 0, fresh);
    }
  }
  return next;
}

/** Delete cells shifting remaining cells left or up (Word Delete Cells). */
export function deleteCells(
  grid: TableCellModel[][],
  row: number,
  col: number,
  shift: 'left' | 'up',
): TableCellModel[][] {
  const next = cloneGrid(grid);
  if (shift === 'left') {
    const target = next[Math.min(next.length - 1, Math.max(0, row))]!;
    target.splice(Math.max(0, col), 1);
    target.push(emptyCell());
  } else {
    for (let r = Math.max(0, row); r < next.length - 1; r += 1) {
      next[r]![col] = { ...(next[r + 1]![col] ?? emptyCell()) };
    }
    next[next.length - 1]![col] = emptyCell();
  }
  return next;
}

/** Merge a rectangle into its top-left cell (text joined, spans set). */
export function mergeCells(
  grid: TableCellModel[][],
  rowFrom: number,
  colFrom: number,
  rowTo: number,
  colTo: number,
): TableCellModel[][] {
  const next = cloneGrid(grid);
  const r0 = Math.max(0, Math.min(rowFrom, rowTo));
  const r1 = Math.min(next.length - 1, Math.max(rowFrom, rowTo));
  const c0 = Math.max(0, Math.min(colFrom, colTo));
  const c1 = Math.min((next[0]?.length ?? 1) - 1, Math.max(colFrom, colTo));
  const texts: string[] = [];
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) if (next[r]![c]!.text) texts.push(next[r]![c]!.text);
  }
  next[r0]![c0] = {
    ...(next[r0]![c0] ?? emptyCell()),
    text: texts.join(' '),
    colspan: c1 - c0 + 1,
    rowspan: r1 - r0 + 1,
  };
  for (let r = r0; r <= r1; r += 1) {
    for (let c = c0; c <= c1; c += 1) {
      if (r !== r0 || c !== c0) next[r]![c] = { ...emptyCell(), colspan: 0, rowspan: 0 };
    }
  }
  return next;
}

/** Split a merged cell back into single cells (text stays top-left). */
export function splitCell(grid: TableCellModel[][], row: number, col: number): TableCellModel[][] {
  const next = cloneGrid(grid);
  const cell = next[row]?.[col];
  if (!cell) return next;
  for (let r = row; r < Math.min(next.length, row + cell.rowspan); r += 1) {
    for (let c = col; c < Math.min(next[r]!.length, col + cell.colspan); c += 1) {
      if (r !== row || c !== col) next[r]![c] = emptyCell();
    }
  }
  cell.colspan = 1;
  cell.rowspan = 1;
  return next;
}

/** Split into two tables at a row (Word Split Table). */
export function splitTableAtRow(
  grid: TableCellModel[][],
  row: number,
): [TableCellModel[][], TableCellModel[][]] {
  const index = Math.min(grid.length - 1, Math.max(1, row));
  return [cloneGrid(grid.slice(0, index)), cloneGrid(grid.slice(index))];
}

export interface SortKey {
  column: number;
  direction: 'ascending' | 'descending';
  type: 'text' | 'number' | 'date';
}

/** Multi-key sort; the header row stays put when `hasHeader`. */
export function sortTable(
  grid: TableCellModel[][],
  keys: SortKey[],
  hasHeader = true,
): TableCellModel[][] {
  const next = cloneGrid(grid);
  const head = hasHeader && next.length > 1 ? next.slice(0, 1) : [];
  const body = next.slice(head.length);
  const value = (cell: TableCellModel | undefined, type: SortKey['type']): number | string => {
    const text = cell?.text ?? '';
    if (type === 'number') return Number.parseFloat(text.replace(/[^0-9.-]/g, '')) || 0;
    if (type === 'date') return Date.parse(text) || 0;
    return text.toLocaleLowerCase();
  };
  body.sort((a, b) => {
    for (const key of keys.slice(0, 3)) {
      const va = value(a[key.column], key.type);
      const vb = value(b[key.column], key.type);
      const order = va < vb ? -1 : va > vb ? 1 : 0;
      if (order !== 0) return key.direction === 'descending' ? -order : order;
    }
    return 0;
  });
  return [...head, ...body];
}

/** Even column widths (cm) across a total width. */
export function distributeColumnWidths(columns: number, totalCm = 16): number[] {
  const n = Math.min(63, Math.max(1, columns));
  return Array.from({ length: n }, () => Math.round((totalCm / n) * 100) / 100);
}

/** AutoFit-to-contents widths (cm) proportional to longest cell text. */
export function autoFitColumnWidths(grid: TableCellModel[][], totalCm = 16): number[] {
  const cols = grid[0]?.length ?? 1;
  const weights = Array.from({ length: cols }, (_, col) =>
    Math.max(4, ...grid.map((row) => (row[col]?.text.length ?? 0) + 2)),
  );
  const sum = weights.reduce((total, weight) => total + weight, 0);
  return weights.map((weight) => Math.round((weight / sum) * totalCm * 100) / 100);
}

// ---------------------------------------------------------------- formulas

export function columnLetters(col: number): string {
  let letters = '';
  let n = col + 1;
  while (n > 0) {
    letters = String.fromCharCode(65 + ((n - 1) % 26)) + letters;
    n = Math.floor((n - 1) / 26);
  }
  return letters;
}

export function parseCellReference(reference: string): { row: number; col: number } | null {
  const match = /^([A-Z]+)([0-9]+)$/i.exec(reference.trim());
  if (!match) return null;
  let col = 0;
  for (const char of match[1]!.toUpperCase()) col = col * 26 + (char.charCodeAt(0) - 64);
  return { row: Number(match[2]) - 1, col: col - 1 };
}

export interface FormulaResult {
  value: number | null;
  formatted: string;
  error: string | null;
}

const FORMULA_FUNCTIONS = [
  'SUM',
  'AVERAGE',
  'COUNT',
  'MAX',
  'MIN',
  'PRODUCT',
  'IF',
  'ROUND',
  'ABS',
  'INT',
  'MOD',
  'SIGN',
  'DEFINED',
  'AND',
  'OR',
  'NOT',
] as const;

export function formatFormulaValue(value: number, format?: string): string {
  if (!format) return String(Math.round(value * 1e10) / 1e10);
  if (format.includes('%')) return `${(value * 100).toFixed(format.includes('.00') ? 2 : 0)}%`;
  const decimals = /\.0+/.exec(format)?.[0].length ? (/\.0+/.exec(format)?.[0].length ?? 1) - 1 : 0;
  const grouped = format.includes(',');
  const prefix = /^[^#0]*/.exec(format)?.[0] ?? '';
  const rendered = value.toLocaleString('en-GB', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: grouped,
  });
  return `${prefix}${rendered}`;
}

/**
 * Word table formula over a text grid. `at` is the formula cell (for
 * ABOVE/LEFT/BELOW/RIGHT); bookmarks resolve through `bookmarks`.
 */
export function evaluateTableFormula(
  formula: string,
  grid: string[][],
  at: { row: number; col: number } = { row: 0, col: 0 },
  bookmarks: Record<string, number> = {},
  format?: string,
): FormulaResult {
  const source = formula.trim().replace(/^=/, '');
  const numeric = (row: number, col: number): number | null => {
    const text = grid[row]?.[col];
    if (text === undefined) return null;
    const parsed = Number.parseFloat(String(text).replace(/[^0-9.eE+-]/g, ''));
    return Number.isFinite(parsed) && /[0-9]/.test(String(text)) ? parsed : null;
  };
  const positional = (direction: string): number[] => {
    const values: number[] = [];
    const step =
      direction === 'ABOVE'
        ? [-1, 0]
        : direction === 'BELOW'
          ? [1, 0]
          : direction === 'LEFT'
            ? [0, -1]
            : [0, 1];
    let row = at.row + (step[0] ?? 0);
    let col = at.col + (step[1] ?? 0);
    while (row >= 0 && col >= 0 && row < grid.length && col < (grid[row]?.length ?? 0)) {
      const value = numeric(row, col);
      if (value === null) break;
      values.push(value);
      row += step[0] ?? 0;
      col += step[1] ?? 0;
    }
    return values;
  };
  const rangeValues = (from: string, to: string): number[] => {
    const a = parseCellReference(from);
    const b = parseCellReference(to);
    if (!a || !b) throw new Error('!Syntax Error');
    const values: number[] = [];
    for (let r = Math.min(a.row, b.row); r <= Math.max(a.row, b.row); r += 1) {
      for (let c = Math.min(a.col, b.col); c <= Math.max(a.col, b.col); c += 1) {
        const value = numeric(r, c);
        if (value !== null) values.push(value);
      }
    }
    return values;
  };

  let pos = 0;
  const peek = () => source[pos];
  const skipSpace = () => {
    while (source[pos] === ' ') pos += 1;
  };

  function parseExpression(): number {
    let value = parseTerm();
    for (;;) {
      skipSpace();
      const op = source.slice(pos, pos + 2);
      if (['<=', '>=', '<>'].includes(op)) {
        pos += 2;
        const right = parseTerm();
        value =
          op === '<='
            ? Number(value <= right)
            : op === '>='
              ? Number(value >= right)
              : Number(value !== right);
      } else if (peek() === '<' || peek() === '>' || peek() === '=') {
        const single = source[pos];
        pos += 1;
        const right = parseTerm();
        value =
          single === '<'
            ? Number(value < right)
            : single === '>'
              ? Number(value > right)
              : Number(value === right);
      } else if (peek() === '+' || peek() === '-') {
        const single = source[pos];
        pos += 1;
        const right = parseTerm();
        value = single === '+' ? value + right : value - right;
      } else return value;
    }
  }
  function parseTerm(): number {
    let value = parseFactor();
    for (;;) {
      skipSpace();
      if (peek() === '*' || peek() === '/' || peek() === '%') {
        const op = source[pos];
        pos += 1;
        const right = parseFactor();
        value = op === '*' ? value * right : op === '/' ? value / right : value % right;
      } else return value;
    }
  }
  function parseFactor(): number {
    skipSpace();
    if (peek() === '-') {
      pos += 1;
      return -parseFactor();
    }
    if (peek() === '+') {
      pos += 1;
      return parseFactor();
    }
    let value = parsePrimary();
    skipSpace();
    if (peek() === '^') {
      pos += 1;
      value = value ** parseFactor();
    }
    return value;
  }
  function parseArguments(): number[][] {
    const args: number[][] = [];
    skipSpace();
    if (peek() === ')') {
      pos += 1;
      return args;
    }
    for (;;) {
      skipSpace();
      const rest = source.slice(pos);
      const positionalMatch = /^(ABOVE|LEFT|BELOW|RIGHT)\b/i.exec(rest);
      const rangeMatch = /^([A-Z]+[0-9]+)\s*:\s*([A-Z]+[0-9]+)/i.exec(rest);
      if (positionalMatch) {
        pos += positionalMatch[0].length;
        args.push(positional(positionalMatch[1]!.toUpperCase()));
      } else if (rangeMatch) {
        pos += rangeMatch[0].length;
        args.push(rangeValues(rangeMatch[1] ?? '', rangeMatch[2] ?? ''));
      } else {
        args.push([parseExpression()]);
      }
      skipSpace();
      if (peek() === ',') {
        pos += 1;
        continue;
      }
      if (peek() === ')') {
        pos += 1;
        return args;
      }
      throw new Error('!Syntax Error');
    }
  }
  function parsePrimary(): number {
    skipSpace();
    if (peek() === '(') {
      pos += 1;
      const value = parseExpression();
      skipSpace();
      if (peek() !== ')') throw new Error('!Syntax Error');
      pos += 1;
      return value;
    }
    const rest = source.slice(pos);
    const numberMatch = /^[0-9]*\.?[0-9]+/.exec(rest);
    if (numberMatch) {
      pos += numberMatch[0].length;
      return Number(numberMatch[0]);
    }
    const nameMatch = /^[A-Za-z_][A-Za-z0-9_]*/.exec(rest);
    if (!nameMatch) throw new Error('!Syntax Error');
    const name = nameMatch[0].toUpperCase();
    pos += nameMatch[0].length;
    skipSpace();
    if (peek() === '(') {
      if (!(FORMULA_FUNCTIONS as readonly string[]).includes(name))
        throw new Error('!Syntax Error');
      pos += 1;
      const args = parseArguments();
      const flat = args.flat();
      const first = args[0]?.[0] ?? 0;
      switch (name) {
        case 'SUM':
          return flat.reduce((total, value) => total + value, 0);
        case 'AVERAGE':
          return flat.length ? flat.reduce((t, v) => t + v, 0) / flat.length : 0;
        case 'COUNT':
          return flat.length;
        case 'MAX':
          return flat.length ? Math.max(...flat) : 0;
        case 'MIN':
          return flat.length ? Math.min(...flat) : 0;
        case 'PRODUCT':
          return flat.reduce((total, value) => total * value, 1);
        case 'IF':
          return first !== 0 ? (args[1]?.[0] ?? 0) : (args[2]?.[0] ?? 0);
        case 'ROUND': {
          const digits = args[1]?.[0] ?? 0;
          const factor = 10 ** digits;
          return Math.round(first * factor) / factor;
        }
        case 'ABS':
          return Math.abs(first);
        case 'INT':
          return Math.floor(first);
        case 'MOD':
          return first % (args[1]?.[0] ?? 1);
        case 'SIGN':
          return Math.sign(first);
        case 'DEFINED':
          return args.length > 0 && args[0]!.length > 0 ? 1 : 0;
        case 'AND':
          return flat.every((value) => value !== 0) ? 1 : 0;
        case 'OR':
          return flat.some((value) => value !== 0) ? 1 : 0;
        case 'NOT':
          return first === 0 ? 1 : 0;
        default:
          throw new Error('!Syntax Error');
      }
    }
    if (name === 'TRUE') return 1;
    if (name === 'FALSE') return 0;
    const cell = parseCellReference(name);
    if (cell) return numeric(cell.row, cell.col) ?? 0;
    const bookmark = bookmarks[name] ?? bookmarks[nameMatch[0]];
    if (bookmark === undefined) throw new Error('!Undefined Bookmark');
    return bookmark;
  }

  try {
    if (!source) throw new Error('!Syntax Error');
    const value = parseExpression();
    skipSpace();
    if (pos < source.length) throw new Error('!Syntax Error');
    if (!Number.isFinite(value)) throw new Error('!Syntax Error');
    return { value, formatted: formatFormulaValue(value, format), error: null };
  } catch (error) {
    const message = error instanceof Error ? error.message : '!Syntax Error';
    return { value: null, formatted: message, error: message };
  }
}

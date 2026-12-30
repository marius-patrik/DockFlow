import { parseA1Range } from './parse-a1-range';
import {
  columnIndex,
  type SheetCell,
  type SheetWorkbook,
  type SheetWorksheet,
} from './sheet-model';

/**
 * Sort & Filter + Data Tools engine (.agents/notes/requirements/sheet-sort-filter.md).
 * Pure functions over SheetWorkbook; procedures run them server-side.
 */

export type SheetSortOrder = 'asc' | 'desc';
export interface SheetSortLevel {
  /** Column offset inside the range (rows) or row offset (left-to-right). */
  index: number;
  order?: SheetSortOrder | undefined;
  sortBy?: 'values' | 'cellColor' | 'fontColor' | undefined;
  /** Custom order list name ('weekdays' | 'months') or explicit entries. */
  customList?: string | string[] | undefined;
  /** Colour to bring first when sorting by colour. */
  color?: string | undefined;
}

export type SheetFilterKind =
  | 'values'
  | 'contains'
  | 'beginsWith'
  | 'endsWith'
  | 'equals'
  | 'notEquals'
  | 'greaterThan'
  | 'lessThan'
  | 'between'
  | 'top10'
  | 'aboveAverage'
  | 'belowAverage'
  | 'blanks'
  | 'nonBlanks'
  | 'cellColor';

export interface SheetFilterCriteria {
  column: number;
  kind: SheetFilterKind;
  values?: (string | number | boolean)[] | undefined;
  value?: string | number | undefined;
  value2?: number | undefined;
}

export const WEEKDAY_LIST = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];
export const MONTH_LIST = [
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

function isBlank(cell: SheetCell | undefined): boolean {
  return !cell || cell.v === null || cell.v === undefined || cell.v === '';
}

/** Excel ordering rank: numbers < text < logicals < errors. */
function rank(cell: SheetCell | undefined): number {
  const v = cell?.v;
  if (typeof v === 'number') return 0;
  if (typeof v === 'string') return v.startsWith('#') && v.endsWith('!') ? 3 : 1;
  if (typeof v === 'boolean') return 2;
  return 4;
}

export function compareCells(
  a: SheetCell | undefined,
  b: SheetCell | undefined,
  caseSensitive = false,
): number {
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  const va = a?.v;
  const vb = b?.v;
  if (typeof va === 'number' && typeof vb === 'number') return va - vb;
  if (typeof va === 'boolean' && typeof vb === 'boolean') return Number(va) - Number(vb);
  const sa = String(va ?? '');
  const sb = String(vb ?? '');
  return caseSensitive
    ? sa < sb
      ? -1
      : sa > sb
        ? 1
        : 0
    : sa.localeCompare(sb, undefined, { sensitivity: 'base' });
}

function styleOf(workbook: SheetWorkbook, cell: SheetCell | undefined) {
  if (!cell?.s) return undefined;
  const style = typeof cell.s === 'string' ? workbook.styles[cell.s] : cell.s;
  return style as { bg?: { rgb?: string }; cl?: { rgb?: string } } | undefined;
}

function colorOf(
  workbook: SheetWorkbook,
  cell: SheetCell | undefined,
  sortBy: 'cellColor' | 'fontColor',
): string {
  const style = styleOf(workbook, cell);
  const rgb = sortBy === 'cellColor' ? style?.bg?.rgb : style?.cl?.rgb;
  return (rgb ?? '').toLowerCase();
}

function resolveList(
  workbook: SheetWorkbook,
  customList: string | string[] | undefined,
): string[] | null {
  if (!customList) return null;
  if (Array.isArray(customList)) return customList;
  if (customList === 'weekdays') return WEEKDAY_LIST;
  if (customList === 'months') return MONTH_LIST;
  const found = workbook.customLists.find((l) => l[0] === customList);
  // Stored form is [name, ...entries]; the name is not a sort entry.
  return found ? found.slice(1) : null;
}

export interface SheetCustomList {
  name: string;
  entries: string[];
}

/** Parse typed custom-list entries: comma or newline separated, deduped. */
export function parseCustomListEntries(input: string | readonly string[]): string[] {
  const raw = typeof input === 'string' ? input.split(/[\n,]/) : [...input];
  const seen = new Set<string>();
  const entries: string[] = [];
  for (const item of raw) {
    const entry = item.trim();
    if (!entry || seen.has(entry.toLowerCase())) continue;
    seen.add(entry.toLowerCase());
    entries.push(entry);
  }
  return entries;
}

export function listCustomLists(workbook: SheetWorkbook): SheetCustomList[] {
  return workbook.customLists
    .filter((l) => l.length > 0 && l[0])
    .map((l) => ({ name: l[0] as string, entries: l.slice(1) }));
}

/**
 * Create a named custom sort list on the workbook (Excel: File > Options
 * > Advanced > Edit Custom Lists). Reserved built-in names and duplicate
 * names (case-insensitive) are refused, never silently overwritten.
 */
export function createCustomList(
  workbook: SheetWorkbook,
  name: string,
  entries: string | readonly string[],
): { workbook: SheetWorkbook; list: SheetCustomList } {
  const cleanName = name.trim();
  if (!cleanName) throw new Error('Custom list name is required');
  if (['weekdays', 'months'].includes(cleanName.toLowerCase()))
    throw new Error(`"${cleanName}" is a built-in custom list`);
  const cleanEntries = parseCustomListEntries(entries);
  if (cleanEntries.length === 0) throw new Error('Custom list needs at least one entry');
  if (workbook.customLists.some((l) => l[0]?.toLowerCase() === cleanName.toLowerCase()))
    throw new Error(`Custom list "${cleanName}" already exists`);
  const next = clone(workbook);
  next.customLists = [...next.customLists, [cleanName, ...cleanEntries]];
  return { workbook: next, list: { name: cleanName, entries: cleanEntries } };
}

export function deleteCustomList(
  workbook: SheetWorkbook,
  name: string,
): { workbook: SheetWorkbook; deleted: boolean } {
  const target = name.trim().toLowerCase();
  if (!workbook.customLists.some((l) => l[0]?.toLowerCase() === target))
    return { workbook, deleted: false };
  const next = clone(workbook);
  next.customLists = next.customLists.filter((l) => l[0]?.toLowerCase() !== target);
  return { workbook: next, deleted: true };
}

function levelCompare(
  workbook: SheetWorkbook,
  level: SheetSortLevel,
  a: SheetCell | undefined,
  b: SheetCell | undefined,
  caseSensitive: boolean,
): number {
  // Blanks always last, either direction (Excel rule).
  const blankA = isBlank(a);
  const blankB = isBlank(b);
  if (blankA !== blankB) return blankA ? 1 : -1;
  if (blankA) return 0;
  const dir = level.order === 'desc' ? -1 : 1;
  if (level.sortBy === 'cellColor' || level.sortBy === 'fontColor') {
    const ca = colorOf(workbook, a, level.sortBy);
    const cb = colorOf(workbook, b, level.sortBy);
    const want = (level.color ?? '').toLowerCase();
    if (want) {
      const hitA = ca === want;
      const hitB = cb === want;
      if (hitA !== hitB) return (hitA ? -1 : 1) * dir;
    }
    if (ca !== cb) return (ca < cb ? -1 : 1) * dir;
    return 0;
  }
  const list = resolveList(workbook, level.customList);
  if (list) {
    const lower = list.map((x) => x.toLowerCase());
    const ia = lower.indexOf(String(a?.v ?? '').toLowerCase());
    const ib = lower.indexOf(String(b?.v ?? '').toLowerCase());
    if (ia !== -1 || ib !== -1) {
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return (ia - ib) * dir;
    }
  }
  return compareCells(a, b, caseSensitive) * dir;
}

export interface SortOptions {
  sheetName?: string | undefined;
  range: string;
  levels: SheetSortLevel[];
  hasHeaders?: boolean | undefined;
  caseSensitive?: boolean | undefined;
  orientation?: 'topToBottom' | 'leftToRight' | undefined;
}

export function sortRange(
  workbook: SheetWorkbook,
  options: SortOptions,
): { workbook: SheetWorkbook; sorted: number } {
  const range = parseA1Range(options.range);
  if (!range || options.levels.length === 0) return { workbook, sorted: 0 };
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const leftToRight = options.orientation === 'leftToRight';
  const start = (leftToRight ? range.startColumn : range.startRow) + (options.hasHeaders ? 1 : 0);
  const end = leftToRight ? range.endColumn : range.endRow;
  const lines: number[] = [];
  for (let i = start; i <= end; i++) lines.push(i);
  const keyCell = (line: number, level: SheetSortLevel) =>
    leftToRight
      ? cellAt(sheet, range.startRow + level.index, line)
      : cellAt(sheet, line, range.startColumn + level.index);
  const sortedLines = [...lines].sort((x, y) => {
    for (const level of options.levels) {
      const c = levelCompare(
        next,
        level,
        keyCell(x, level),
        keyCell(y, level),
        options.caseSensitive ?? false,
      );
      if (c !== 0) return c;
    }
    return x - y;
  });
  // Snapshot the block, then write lines back in sorted order.
  const block = new Map<string, SheetCell | undefined>();
  for (let r = range.startRow; r <= range.endRow; r++)
    for (let c = range.startColumn; c <= range.endColumn; c++)
      block.set(`${r},${c}`, cellAt(sheet, r, c));
  sortedLines.forEach((source, i) => {
    const target = lines[i] as number;
    if (leftToRight) {
      for (let r = range.startRow; r <= range.endRow; r++)
        setCell(sheet, r, target, block.get(`${r},${source}`));
    } else {
      for (let c = range.startColumn; c <= range.endColumn; c++)
        setCell(sheet, target, c, block.get(`${source},${c}`));
    }
  });
  return { workbook: next, sorted: lines.length };
}

/** Distinct values in a filter column (dropdown list), Excel-ordered. */
export function filterValues(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; column: number },
): { values: (string | number | boolean)[] } {
  const sheet = pickSheet(workbook, options.sheetName);
  const range = sheet.autoFilter?.range;
  if (!range) return { values: [] };
  const seen = new Map<string, SheetCell>();
  for (let r = range.startRow + 1; r <= range.endRow; r++) {
    const cell = cellAt(sheet, r, options.column);
    if (isBlank(cell)) continue;
    seen.set(`${typeof cell?.v}:${String(cell?.v)}`, cell as SheetCell);
  }
  const cells = [...seen.values()].sort((a, b) => compareCells(a, b));
  return { values: cells.map((c) => c.v as string | number | boolean) };
}

function criteriaMatches(
  workbook: SheetWorkbook,
  sheet: SheetWorksheet,
  row: number,
  criteria: SheetFilterCriteria,
  columnCells: SheetCell[],
): boolean {
  const cell = cellAt(sheet, row, criteria.column);
  const v = cell?.v;
  const text = String(v ?? '').toLowerCase();
  const needle = String(criteria.value ?? '').toLowerCase();
  switch (criteria.kind) {
    case 'blanks':
      return isBlank(cell);
    case 'nonBlanks':
      return !isBlank(cell);
    case 'values':
      return (criteria.values ?? []).some(
        (x) => String(x).toLowerCase() === text && typeof x === typeof v,
      );
    case 'contains':
      return text.includes(needle);
    case 'beginsWith':
      return text.startsWith(needle);
    case 'endsWith':
      return text.endsWith(needle);
    case 'equals':
      return text === needle;
    case 'notEquals':
      return text !== needle;
    case 'greaterThan':
      return typeof v === 'number' && v > Number(criteria.value);
    case 'lessThan':
      return typeof v === 'number' && v < Number(criteria.value);
    case 'between':
      return typeof v === 'number' && v >= Number(criteria.value) && v <= Number(criteria.value2);
    case 'top10': {
      if (typeof v !== 'number') return false;
      const nums = columnCells
        .map((c) => c.v)
        .filter((x): x is number => typeof x === 'number')
        .sort((a, b) => b - a);
      const n = Math.max(1, Math.min(500, Number(criteria.value ?? 10)));
      const threshold = nums[Math.min(n, nums.length) - 1];
      return threshold !== undefined && v >= threshold;
    }
    case 'aboveAverage':
    case 'belowAverage': {
      if (typeof v !== 'number') return false;
      const nums = columnCells.map((c) => c.v).filter((x): x is number => typeof x === 'number');
      if (nums.length === 0) return false;
      const avg = nums.reduce((a, b) => a + b, 0) / nums.length;
      return criteria.kind === 'aboveAverage' ? v > avg : v < avg;
    }
    case 'cellColor':
      return colorOf(workbook, cell, 'cellColor') === needle;
    default:
      return true;
  }
}

function reapplyFilter(workbook: SheetWorkbook, sheet: SheetWorksheet) {
  const filter = sheet.autoFilter;
  if (!filter) return { visible: 0, hidden: 0 };
  const { range, criteria } = filter;
  const columnCells = new Map<number, SheetCell[]>();
  for (const c of criteria) {
    const cells: SheetCell[] = [];
    for (let r = range.startRow + 1; r <= range.endRow; r++) {
      const cell = cellAt(sheet, r, c.column);
      if (cell) cells.push(cell);
    }
    columnCells.set(c.column, cells);
  }
  let visible = 0;
  let hidden = 0;
  for (let r = range.startRow + 1; r <= range.endRow; r++) {
    const show = criteria.every((c) =>
      criteriaMatches(workbook, sheet, r, c, columnCells.get(c.column) ?? []),
    );
    sheet.rowData[String(r)] ??= {};
    const rowData = sheet.rowData[String(r)] as { h?: number; hd?: number };
    if (show) {
      delete rowData.hd;
      visible++;
    } else {
      rowData.hd = 1;
      hidden++;
    }
    if (Object.keys(rowData).length === 0) delete sheet.rowData[String(r)];
  }
  return { visible, hidden };
}

export function setAutoFilter(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string },
): { workbook: SheetWorkbook } {
  const range = parseA1Range(options.range);
  if (!range) return { workbook };
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  sheet.autoFilter = { range, criteria: sheet.autoFilter?.criteria ?? [] };
  reapplyFilter(next, sheet);
  return { workbook: next };
}

export function applyFilter(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; criteria: SheetFilterCriteria },
): { workbook: SheetWorkbook; visible: number; hidden: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  if (!sheet.autoFilter) return { workbook: next, visible: 0, hidden: 0 };
  sheet.autoFilter.criteria = [
    ...sheet.autoFilter.criteria.filter((c) => c.column !== options.criteria.column),
    { ...options.criteria, values: options.criteria.values ?? [] },
  ];
  return { workbook: next, ...reapplyFilter(next, sheet) };
}

export function clearFilter(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; column?: number | undefined },
): { workbook: SheetWorkbook } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  if (!sheet.autoFilter) return { workbook: next };
  sheet.autoFilter.criteria =
    options.column === undefined
      ? []
      : sheet.autoFilter.criteria.filter((c) => c.column !== options.column);
  reapplyFilter(next, sheet);
  return { workbook: next };
}

function wildcardMatch(pattern: string, text: string): boolean {
  const regex = new RegExp(
    `^${pattern
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.')}$`,
    'i',
  );
  return regex.test(text);
}

function advancedCellMatches(cell: SheetCell | undefined, criterion: string): boolean {
  const trimmed = criterion.trim();
  if (trimmed === '') return true;
  const op = /^(>=|<=|<>|>|<|=)(.*)$/.exec(trimmed);
  const v = cell?.v;
  if (op) {
    const [, operator, raw] = op as unknown as [string, string, string];
    const num = Number(raw);
    if (typeof v === 'number' && raw.trim() !== '' && !Number.isNaN(num)) {
      switch (operator) {
        case '>=':
          return v >= num;
        case '<=':
          return v <= num;
        case '>':
          return v > num;
        case '<':
          return v < num;
        case '<>':
          return v !== num;
        default:
          return v === num;
      }
    }
    const text = String(v ?? '');
    switch (operator) {
      case '<>':
        return !wildcardMatch(raw, text);
      case '=':
        return wildcardMatch(raw, text);
      case '>':
        return text.toLowerCase() > raw.toLowerCase();
      case '<':
        return text.toLowerCase() < raw.toLowerCase();
      case '>=':
        return text.toLowerCase() >= raw.toLowerCase();
      default:
        return text.toLowerCase() <= raw.toLowerCase();
    }
  }
  if (typeof v === 'number' && !Number.isNaN(Number(trimmed))) return v === Number(trimmed);
  return wildcardMatch(trimmed, String(v ?? ''));
}

export function advancedFilter(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    listRange: string;
    criteriaRange: string;
    copyTo?: string | undefined;
    uniqueOnly?: boolean | undefined;
  },
): { workbook: SheetWorkbook; matched: number } {
  const list = parseA1Range(options.listRange);
  const criteria = parseA1Range(options.criteriaRange);
  if (!list || !criteria) return { workbook, matched: 0 };
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const headers = new Map<string, number>();
  for (let c = list.startColumn; c <= list.endColumn; c++) {
    const name = String(cellAt(sheet, list.startRow, c)?.v ?? '').toLowerCase();
    if (name) headers.set(name, c);
  }
  const criteriaColumns: { listColumn: number; criteriaColumn: number }[] = [];
  for (let c = criteria.startColumn; c <= criteria.endColumn; c++) {
    const name = String(cellAt(sheet, criteria.startRow, c)?.v ?? '').toLowerCase();
    const listColumn = headers.get(name);
    if (listColumn !== undefined) criteriaColumns.push({ listColumn, criteriaColumn: c });
  }
  const matchedRows: number[] = [];
  const seen = new Set<string>();
  for (let r = list.startRow + 1; r <= list.endRow; r++) {
    const rowMatches =
      criteriaColumns.length === 0 ||
      Array.from(
        { length: criteria.endRow - criteria.startRow },
        (_, i) => criteria.startRow + 1 + i,
      ).some((cr) =>
        criteriaColumns.every(({ listColumn, criteriaColumn }) =>
          advancedCellMatches(
            cellAt(sheet, r, listColumn),
            String(cellAt(sheet, cr, criteriaColumn)?.v ?? ''),
          ),
        ),
      );
    if (!rowMatches) continue;
    if (options.uniqueOnly) {
      const key = Array.from({ length: list.endColumn - list.startColumn + 1 }, (_, i) =>
        String(cellAt(sheet, r, list.startColumn + i)?.v ?? ''),
      ).join('\u0000');
      if (seen.has(key)) continue;
      seen.add(key);
    }
    matchedRows.push(r);
  }
  const copyTo = options.copyTo ? parseA1Range(options.copyTo) : null;
  if (copyTo) {
    for (let c = list.startColumn; c <= list.endColumn; c++)
      setCell(
        sheet,
        copyTo.startRow,
        copyTo.startColumn + (c - list.startColumn),
        cellAt(sheet, list.startRow, c),
      );
    matchedRows.forEach((r, i) => {
      for (let c = list.startColumn; c <= list.endColumn; c++)
        setCell(
          sheet,
          copyTo.startRow + 1 + i,
          copyTo.startColumn + (c - list.startColumn),
          cellAt(sheet, r, c),
        );
    });
  } else {
    const matchedSet = new Set(matchedRows);
    for (let r = list.startRow + 1; r <= list.endRow; r++) {
      sheet.rowData[String(r)] ??= {};
      const rowData = sheet.rowData[String(r)] as { h?: number; hd?: number };
      if (matchedSet.has(r)) delete rowData.hd;
      else rowData.hd = 1;
      if (Object.keys(rowData).length === 0) delete sheet.rowData[String(r)];
    }
  }
  return { workbook: next, matched: matchedRows.length };
}

export function removeDuplicates(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    range: string;
    columns?: number[] | undefined;
    hasHeaders?: boolean | undefined;
  },
): { workbook: SheetWorkbook; removed: number; remaining: number } {
  const range = parseA1Range(options.range);
  if (!range) return { workbook, removed: 0, remaining: 0 };
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const firstData = range.startRow + (options.hasHeaders ? 1 : 0);
  const columns =
    options.columns && options.columns.length > 0
      ? options.columns.map((c) => range.startColumn + c)
      : Array.from(
          { length: range.endColumn - range.startColumn + 1 },
          (_, i) => range.startColumn + i,
        );
  const seen = new Set<string>();
  const keep: number[] = [];
  for (let r = firstData; r <= range.endRow; r++) {
    const key = columns.map((c) => String(cellAt(sheet, r, c)?.v ?? '')).join('\u0000');
    if (seen.has(key)) continue;
    seen.add(key);
    keep.push(r);
  }
  const rows = keep.map((r) =>
    Array.from({ length: range.endColumn - range.startColumn + 1 }, (_, i) =>
      cellAt(sheet, r, range.startColumn + i),
    ),
  );
  for (let r = firstData; r <= range.endRow; r++) {
    const row = rows[r - firstData];
    for (let c = range.startColumn; c <= range.endColumn; c++)
      setCell(sheet, r, c, row?.[c - range.startColumn]);
  }
  return {
    workbook: next,
    removed: range.endRow - firstData + 1 - keep.length,
    remaining: keep.length,
  };
}

function splitDelimited(text: string, delimiters: string[], qualifier: string): string[] {
  const out: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (quoted) {
      if (ch === qualifier) {
        if (text[i + 1] === qualifier) {
          current += qualifier;
          i++;
        } else quoted = false;
      } else current += ch;
    } else if (ch === qualifier && current === '') {
      quoted = true;
    } else if (delimiters.includes(ch)) {
      out.push(current);
      current = '';
      // Consecutive delimiters count as one (Excel option default off for
      // tabs in paste, on in wizard when chosen; wizard default here).
      while (delimiters.includes(text[i + 1] as string)) i++;
    } else current += ch;
  }
  out.push(current);
  return out;
}

function coerce(text: string, format: 'general' | 'text' | 'skip'): SheetCell | undefined {
  if (format === 'skip' || text === '') return undefined;
  if (format === 'text') return { v: text, t: 4 };
  const num = Number(text.replace(/[,%]/g, ''));
  if (text.trim() !== '' && !Number.isNaN(num) && /^[-+0-9.,eE%$]+$/.test(text.trim()))
    return { v: text.trim().endsWith('%') ? num / 100 : num, t: 2 };
  if (/^(TRUE|FALSE)$/i.test(text.trim())) return { v: text.trim().toUpperCase() === 'TRUE', t: 3 };
  return { v: text, t: 1 };
}

export function textToColumns(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    range: string;
    delimiters?: string[] | undefined;
    widths?: number[] | undefined;
    qualifier?: string | undefined;
    destination?: string | undefined;
    formats?: ('general' | 'text' | 'skip')[] | undefined;
  },
): { workbook: SheetWorkbook; rows: number; columns: number } {
  const range = parseA1Range(options.range);
  if (!range) return { workbook, rows: 0, columns: 0 };
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const dest = options.destination ? parseA1Range(options.destination) : null;
  const destRow = dest?.startRow ?? range.startRow;
  const destColumn = dest?.startColumn ?? range.startColumn;
  const delimiters = options.delimiters?.length ? options.delimiters : [','];
  let maxColumns = 0;
  let rows = 0;
  for (let r = range.startRow; r <= range.endRow; r++) {
    const text = String(cellAt(sheet, r, range.startColumn)?.v ?? '');
    let parts: string[];
    if (options.widths?.length) {
      parts = [];
      let pos = 0;
      for (const width of options.widths) {
        parts.push(text.slice(pos, pos + width).trim());
        pos += width;
      }
      if (pos < text.length) parts.push(text.slice(pos).trim());
    } else {
      parts = splitDelimited(text, delimiters, options.qualifier ?? '"');
    }
    maxColumns = Math.max(maxColumns, parts.length);
    parts.forEach((part, i) => {
      setCell(
        sheet,
        destRow + (r - range.startRow),
        destColumn + i,
        coerce(part, options.formats?.[i] ?? 'general'),
      );
    });
    rows++;
  }
  return { workbook: next, rows, columns: maxColumns };
}

/** Column letter (A) or 1-based number to zero-based index, for panel input. */
export function columnFromInput(input: string): number {
  const trimmed = input.trim().toUpperCase();
  if (/^[A-Z]{1,3}$/.test(trimmed)) return columnIndex(trimmed);
  const n = Number(trimmed);
  return Number.isInteger(n) && n >= 1 ? n - 1 : 0;
}

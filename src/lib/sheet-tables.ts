import { formatA1Range, parseA1Range, type SheetRange } from './sheet-a1-range';
import {
  columnLetters,
  isValidDefinedName,
  type SheetCell,
  type SheetTable,
  type SheetTableColumn,
  type SheetWorkbook,
  type SheetWorksheet,
} from './sheet-model';
import { applyTableStyle, type TableStyleOptions } from './sheet-styles';
import { deleteRows, insertRows } from './sheet-structure';

/**
 * Insert > Tables engine (slice 13, docs/plans/sheet-tables.md):
 * bound Excel Table objects over SheetWorkbook — create with/without
 * headers, rename/resize/convert, style options, total-row
 * aggregates, calculated columns, remove duplicates, and structured
 * reference expansion for the calc engine. Pure; procedures run it
 * server-side.
 */

export type TableTotalFunction = NonNullable<SheetTableColumn['totalFunction']>;

export interface TableInfo {
  name: string;
  sheetName: string;
  range: string;
  headerRow: boolean;
  totalRow: boolean;
  styleId: string;
  options: SheetTable['options'];
  columns: SheetTableColumn[];
  dataRows: number;
}

const SUBTOTAL_CODES: Record<Exclude<TableTotalFunction, 'none' | 'custom'>, number> = {
  average: 101,
  countNums: 102,
  count: 103,
  max: 104,
  min: 105,
  stdDev: 107,
  var: 110,
  sum: 109,
};

function clone(workbook: SheetWorkbook): SheetWorkbook {
  return structuredClone(workbook);
}
function sameName(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}
function pickSheet(workbook: SheetWorkbook, sheetName?: string): SheetWorksheet {
  const sheet = sheetName
    ? Object.values(workbook.sheets).find((s) => sameName(s.name, sheetName))
    : workbook.sheets[workbook.sheetOrder[0] as string];
  if (!sheet) throw new Error(`Sheet not found: ${sheetName ?? '(first)'}`);
  return sheet;
}
function cellAt(sheet: SheetWorksheet, row: number, col: number): SheetCell | undefined {
  return sheet.cellData[String(row)]?.[String(col)];
}
function setCell(sheet: SheetWorksheet, row: number, col: number, cell: SheetCell): void {
  sheet.cellData[String(row)] ??= {};
  (sheet.cellData[String(row)] as Record<string, SheetCell>)[String(col)] = cell;
}
function overlaps(a: SheetRange, b: SheetRange): boolean {
  return (
    a.startRow <= b.endRow &&
    b.startRow <= a.endRow &&
    a.startColumn <= b.endColumn &&
    b.startColumn <= a.endColumn
  );
}
export function allTables(
  workbook: SheetWorkbook,
): { sheet: SheetWorksheet; table: SheetTable }[] {
  const out: { sheet: SheetWorksheet; table: SheetTable }[] = [];
  for (const id of workbook.sheetOrder) {
    const sheet = workbook.sheets[id];
    if (sheet) for (const table of sheet.tables) out.push({ sheet, table });
  }
  return out;
}
function findTable(
  workbook: SheetWorkbook,
  tableName: string,
): { sheet: SheetWorksheet; table: SheetTable } {
  const found = allTables(workbook).find(({ table }) => sameName(table.name, tableName));
  if (!found) throw new Error(`Table not found: ${tableName}`);
  return found;
}
function tableInfo(sheet: SheetWorksheet, table: SheetTable): TableInfo {
  const dataStart = table.range.startRow + (table.headerRow ? 1 : 0);
  const dataEnd = table.range.endRow - (table.totalRow ? 1 : 0);
  return {
    name: table.name,
    sheetName: sheet.name,
    range: formatA1Range(table.range),
    headerRow: table.headerRow,
    totalRow: table.totalRow,
    styleId: table.styleId,
    options: { ...table.options },
    columns: structuredClone(table.columns),
    dataRows: Math.max(0, dataEnd - dataStart + 1),
  };
}
export function listTables(workbook: SheetWorkbook): { tables: TableInfo[] } {
  return { tables: allTables(workbook).map(({ sheet, table }) => tableInfo(sheet, table)) };
}

function nameTaken(workbook: SheetWorkbook, name: string, exceptTableId?: string): boolean {
  return (
    allTables(workbook).some(
      ({ table }) => table.id !== exceptTableId && sameName(table.name, name),
    ) || workbook.definedNames.some((d) => sameName(d.name, name))
  );
}
function validateTableName(workbook: SheetWorkbook, name: string, exceptTableId?: string): string {
  const trimmed = name.trim();
  if (!isValidDefinedName(trimmed)) throw new Error(`Invalid table name: ${name}`);
  if (nameTaken(workbook, trimmed, exceptTableId)) {
    throw new Error(`Name already in use: ${trimmed}`);
  }
  return trimmed;
}
function nextTableName(workbook: SheetWorkbook): string {
  for (let n = 1; ; n++) {
    const candidate = `Table${n}`;
    if (!nameTaken(workbook, candidate)) return candidate;
  }
}

/** Excel header repair: blank → ColumnN, duplicates suffixed 2, 3… */
function repairHeaders(raw: string[]): string[] {
  const seen = new Set<string>();
  return raw.map((value, index) => {
    let name = value.trim() || `Column${index + 1}`;
    if (seen.has(name.toLowerCase())) {
      let n = 2;
      while (seen.has(`${name}${n}`.toLowerCase())) n++;
      name = `${name}${n}`;
    }
    seen.add(name.toLowerCase());
    return name;
  });
}

/** Re-apply the bound style + filter state after any table change. */
function restyle(workbook: SheetWorkbook, sheet: SheetWorksheet, table: SheetTable): SheetWorkbook {
  const options: TableStyleOptions = {
    headerRow: table.headerRow,
    totalRow: table.totalRow,
    bandedRows: table.options.bandedRows,
    bandedColumns: table.options.bandedColumns,
    firstColumn: table.options.firstColumn,
    lastColumn: table.options.lastColumn,
    filterButtons: false,
  };
  const result = applyTableStyle(workbook, {
    sheetName: sheet.name,
    range: formatA1Range(table.range),
    styleId: table.styleId,
    options,
  });
  const next = result.workbook;
  const nextSheet = pickSheet(next, sheet.name);
  const dataEnd = table.range.endRow - (table.totalRow ? 1 : 0);
  if (table.options.filterButtons && table.headerRow) {
    nextSheet.autoFilter = {
      range: { ...table.range, endRow: dataEnd },
      criteria: nextSheet.autoFilter?.criteria ?? [],
    };
  } else if (
    nextSheet.autoFilter &&
    overlaps(nextSheet.autoFilter.range, table.range) &&
    nextSheet.autoFilter.range.startRow === table.range.startRow
  ) {
    delete nextSheet.autoFilter;
  }
  return next;
}
function refresh(
  workbook: SheetWorkbook,
  tableName: string,
): { workbook: SheetWorkbook; table: TableInfo } {
  const { sheet, table } = findTable(workbook, tableName);
  const styled = restyle(workbook, sheet, table);
  const found = findTable(styled, tableName);
  return { workbook: styled, table: tableInfo(found.sheet, found.table) };
}

export interface CreateTableOptions {
  sheetName?: string | undefined;
  range: string;
  hasHeaders?: boolean | undefined;
  name?: string | undefined;
  styleId?: string | undefined;
  options?: Partial<SheetTable['options']> | undefined;
}

export function createTable(
  workbook: SheetWorkbook,
  options: CreateTableOptions,
): { workbook: SheetWorkbook; table: TableInfo } {
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  if (parsed.endRow - parsed.startRow > 1_000_000 || parsed.endColumn - parsed.startColumn > 16_383) {
    throw new Error('Table range is too large');
  }
  const hasHeaders = options.hasHeaders ?? true;
  let next = clone(workbook);
  let sheet = pickSheet(next, options.sheetName);
  const range = { ...parsed };
  if (!hasHeaders) {
    // Excel inserts a header row above the data, shifting the sheet.
    const inserted = insertRows(next, {
      sheetName: sheet.name,
      range: `${columnLetters(range.startColumn)}${range.startRow + 1}`,
    });
    next = inserted.workbook;
    sheet = pickSheet(next, options.sheetName);
    range.endRow += 1;
  }
  if (range.endRow === range.startRow) throw new Error('Table needs at least one data row');
  for (const { table } of allTables(next)) {
    const owner = allTables(next).find((t) => t.table === table)?.sheet;
    if (owner === sheet && overlaps(table.range, range)) {
      throw new Error(`Range overlaps table ${table.name}`);
    }
  }
  for (const merge of sheet.mergeData) {
    if (overlaps(merge, range)) throw new Error('Table range contains merged cells');
  }
  const width = range.endColumn - range.startColumn + 1;
  const rawHeaders = Array.from({ length: width }, (_, i) => {
    if (!hasHeaders) return `Column${i + 1}`;
    const cell = cellAt(sheet, range.startRow, range.startColumn + i);
    return cell?.v === null || cell?.v === undefined ? '' : String(cell.v);
  });
  const headers = repairHeaders(rawHeaders);
  headers.forEach((header, i) => {
    const col = range.startColumn + i;
    const existing = cellAt(sheet, range.startRow, col);
    setCell(sheet, range.startRow, col, { ...existing, v: header, t: 1, f: undefined });
  });
  const name = options.name
    ? validateTableName(next, options.name)
    : nextTableName(next);
  const table: SheetTable = {
    id: `table-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    range,
    headerRow: true,
    totalRow: false,
    styleId: options.styleId ?? 'medium-2',
    options: {
      bandedRows: true,
      bandedColumns: false,
      firstColumn: false,
      lastColumn: false,
      filterButtons: true,
      ...options.options,
    },
    columns: headers.map((header) => ({ name: header })),
  };
  sheet.tables.push(table);
  sheet.rowCount = Math.max(sheet.rowCount, range.endRow + 1);
  sheet.columnCount = Math.max(sheet.columnCount, range.endColumn + 1);
  return refresh(next, name);
}

export function renameTable(
  workbook: SheetWorkbook,
  options: { tableName: string; newName: string },
): { workbook: SheetWorkbook; table: TableInfo } {
  const next = clone(workbook);
  const { sheet, table } = findTable(next, options.tableName);
  const oldName = table.name;
  table.name = validateTableName(next, options.newName, table.id);
  const pattern = new RegExp(`(^|[^A-Za-z0-9_.])${escapeRegExp(oldName)}(?=\\[)`, 'gi');
  for (const anySheet of Object.values(next.sheets)) {
    for (const cols of Object.values(anySheet.cellData)) {
      for (const cell of Object.values(cols)) {
        if (cell.f) cell.f = cell.f.replace(pattern, `$1${table.name}`);
      }
    }
  }
  for (const column of table.columns) {
    if (column.totalFormula) {
      column.totalFormula = column.totalFormula.replace(pattern, `$1${table.name}`);
    }
    if (column.calculatedFormula) {
      column.calculatedFormula = column.calculatedFormula.replace(pattern, `$1${table.name}`);
    }
  }
  return { workbook: next, table: tableInfo(sheet, table) };
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function resizeTable(
  workbook: SheetWorkbook,
  options: { tableName: string; range: string },
): { workbook: SheetWorkbook; table: TableInfo } {
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  const next = clone(workbook);
  const { sheet, table } = findTable(next, options.tableName);
  if (parsed.startRow !== table.range.startRow || parsed.startColumn !== table.range.startColumn) {
    throw new Error('Resize keeps the table top-left corner');
  }
  const minRows = (table.headerRow ? 1 : 0) + 1 + (table.totalRow ? 1 : 0);
  if (parsed.endRow - parsed.startRow + 1 < minRows) {
    throw new Error('Table needs at least one data row');
  }
  for (const other of sheet.tables) {
    if (other !== table && overlaps(other.range, parsed)) {
      throw new Error(`Range overlaps table ${other.name}`);
    }
  }
  for (const merge of sheet.mergeData) {
    if (overlaps(merge, parsed)) throw new Error('Table range contains merged cells');
  }
  const width = parsed.endColumn - parsed.startColumn + 1;
  const rawHeaders = Array.from({ length: width }, (_, i) => {
    const existing = table.columns[i]?.name;
    if (existing) return existing;
    const cell = cellAt(sheet, parsed.startRow, parsed.startColumn + i);
    return cell?.v === null || cell?.v === undefined ? '' : String(cell.v);
  });
  const headers = repairHeaders(rawHeaders);
  table.columns = headers.map((header, i) => ({
    ...(table.columns[i] ?? {}),
    name: header,
  }));
  headers.forEach((header, i) => {
    const col = parsed.startColumn + i;
    const existing = cellAt(sheet, parsed.startRow, col);
    setCell(sheet, parsed.startRow, col, { ...existing, v: header, t: 1, f: undefined });
  });
  table.range = { ...parsed };
  writeTotals(sheet, table);
  return refresh(next, table.name);
}

export function convertTableToRange(
  workbook: SheetWorkbook,
  options: { tableName: string },
): { workbook: SheetWorkbook; converted: string; range: string } {
  const next = clone(workbook);
  const { sheet, table } = findTable(next, options.tableName);
  sheet.tables = sheet.tables.filter((t) => t !== table);
  if (
    sheet.autoFilter &&
    sheet.autoFilter.range.startRow === table.range.startRow &&
    overlaps(sheet.autoFilter.range, table.range)
  ) {
    delete sheet.autoFilter;
  }
  return { workbook: next, converted: table.name, range: formatA1Range(table.range) };
}

/** Escape a column name for use inside structured references. */
export function escapeColumnName(name: string): string {
  return name.replace(/([[\]@#'])/g, "'$1");
}

function writeTotals(sheet: SheetWorksheet, table: SheetTable): void {
  if (!table.totalRow) return;
  const row = table.range.endRow;
  table.columns.forEach((column, i) => {
    const col = table.range.startColumn + i;
    const existing = cellAt(sheet, row, col);
    if (column.totalLabel !== undefined) {
      setCell(sheet, row, col, { ...existing, v: column.totalLabel, t: 1, f: undefined });
    } else if (column.totalFunction && column.totalFunction !== 'none') {
      const formula =
        column.totalFunction === 'custom'
          ? (column.totalFormula ?? '')
          : `SUBTOTAL(${SUBTOTAL_CODES[column.totalFunction]},${table.name}[${escapeColumnName(column.name)}])`;
      setCell(sheet, row, col, {
        ...existing,
        v: undefined,
        f: formula.startsWith('=') ? formula : `=${formula}`,
      });
    } else {
      setCell(sheet, row, col, { ...existing, v: undefined, f: undefined });
    }
  });
}

export function setTableOptions(
  workbook: SheetWorkbook,
  options: {
    tableName: string;
    styleId?: string | undefined;
    headerRow?: boolean | undefined;
    totalRow?: boolean | undefined;
    options?: Partial<SheetTable['options']> | undefined;
  },
): { workbook: SheetWorkbook; table: TableInfo } {
  let next = clone(workbook);
  let found = findTable(next, options.tableName);
  if (options.totalRow !== undefined && options.totalRow !== found.table.totalRow) {
    if (options.totalRow) {
      const at = found.table.range.endRow + 1;
      const inserted = insertRows(next, {
        sheetName: found.sheet.name,
        range: `${columnLetters(found.table.range.startColumn)}${at + 1}`,
      });
      next = inserted.workbook;
      found = findTable(next, options.tableName);
      found.table.range.endRow += 1;
      found.table.totalRow = true;
      if (!found.table.columns.some((c) => c.totalFunction || c.totalLabel !== undefined)) {
        const first = found.table.columns[0];
        if (first) first.totalLabel = 'Total';
        const last = found.table.columns[found.table.columns.length - 1];
        if (last && last !== first) last.totalFunction = 'sum';
      }
    } else {
      const at = found.table.range.endRow;
      found.table.totalRow = false;
      const deleted = deleteRows(next, {
        sheetName: found.sheet.name,
        range: `${columnLetters(found.table.range.startColumn)}${at + 1}`,
      });
      next = deleted.workbook;
      found = findTable(next, options.tableName);
      found.table.totalRow = false;
    }
  }
  if (options.headerRow !== undefined) found.table.headerRow = options.headerRow;
  if (options.styleId) found.table.styleId = options.styleId;
  if (options.options) found.table.options = { ...found.table.options, ...options.options };
  writeTotals(found.sheet, found.table);
  return refresh(next, found.table.name);
}

function columnIndexOf(table: SheetTable, column: string | number): number {
  const index =
    typeof column === 'number'
      ? column
      : table.columns.findIndex((c) => sameName(c.name, column));
  if (index < 0 || index >= table.columns.length) {
    throw new Error(`Table column not found: ${column}`);
  }
  return index;
}

export function setTableTotal(
  workbook: SheetWorkbook,
  options: {
    tableName: string;
    column: string | number;
    totalFunction?: TableTotalFunction | undefined;
    label?: string | undefined;
    formula?: string | undefined;
  },
): { workbook: SheetWorkbook; table: TableInfo } {
  let next = clone(workbook);
  let found = findTable(next, options.tableName);
  if (!found.table.totalRow) {
    const enabled = setTableOptions(next, { tableName: options.tableName, totalRow: true });
    next = enabled.workbook;
    found = findTable(next, options.tableName);
  }
  const index = columnIndexOf(found.table, options.column);
  const column = found.table.columns[index] as SheetTableColumn;
  if (options.label !== undefined) {
    column.totalLabel = options.label;
    delete column.totalFunction;
    delete column.totalFormula;
  } else {
    delete column.totalLabel;
    column.totalFunction = options.totalFunction ?? 'sum';
    if (column.totalFunction === 'custom') {
      if (!options.formula) throw new Error('Custom total needs a formula');
      column.totalFormula = options.formula;
    } else {
      delete column.totalFormula;
    }
  }
  writeTotals(found.sheet, found.table);
  return refresh(next, found.table.name);
}

export function setCalculatedColumn(
  workbook: SheetWorkbook,
  options: { tableName: string; column: string | number; formula: string },
): { workbook: SheetWorkbook; table: TableInfo; filled: number; exceptions: string[] } {
  const next = clone(workbook);
  const { sheet, table } = findTable(next, options.tableName);
  const index = columnIndexOf(table, options.column);
  const column = table.columns[index] as SheetTableColumn;
  const formula = options.formula.startsWith('=') ? options.formula : `=${options.formula}`;
  const col = table.range.startColumn + index;
  const dataStart = table.range.startRow + (table.headerRow ? 1 : 0);
  const dataEnd = table.range.endRow - (table.totalRow ? 1 : 0);
  const exceptions: string[] = [];
  let filled = 0;
  for (let row = dataStart; row <= dataEnd; row++) {
    const existing = cellAt(sheet, row, col);
    const differs =
      existing &&
      ((existing.f && existing.f !== formula) ||
        (!existing.f && existing.v !== null && existing.v !== undefined && existing.v !== ''));
    if (differs) exceptions.push(`${columnLetters(col)}${row + 1}`);
    setCell(sheet, row, col, { ...existing, v: undefined, f: formula });
    filled++;
  }
  column.calculatedFormula = formula;
  const refreshed = refresh(next, table.name);
  return { ...refreshed, filled, exceptions };
}

export function removeTableDuplicates(
  workbook: SheetWorkbook,
  options: { tableName: string; columns?: (string | number)[] | undefined },
): { workbook: SheetWorkbook; table: TableInfo; removed: number } {
  const next = clone(workbook);
  const { sheet, table } = findTable(next, options.tableName);
  const keyIndexes = options.columns?.length
    ? options.columns.map((c) => columnIndexOf(table, c))
    : table.columns.map((_, i) => i);
  const dataStart = table.range.startRow + (table.headerRow ? 1 : 0);
  const dataEnd = table.range.endRow - (table.totalRow ? 1 : 0);
  const seen = new Set<string>();
  const kept: (SheetCell | undefined)[][] = [];
  for (let row = dataStart; row <= dataEnd; row++) {
    const cells = table.columns.map((_, i) => cellAt(sheet, row, table.range.startColumn + i));
    const key = keyIndexes
      .map((i) => {
        const cell = cells[i];
        return cell?.f ?? `${typeof cell?.v}:${String(cell?.v ?? '')}`;
      })
      .join('\u0000');
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(cells.map((c) => (c ? structuredClone(c) : undefined)));
  }
  const removed = dataEnd - dataStart + 1 - kept.length;
  kept.forEach((cells, offset) => {
    cells.forEach((cell, i) => {
      const col = table.range.startColumn + i;
      if (cell) setCell(sheet, dataStart + offset, col, cell);
      else if (sheet.cellData[String(dataStart + offset)]) {
        delete (sheet.cellData[String(dataStart + offset)] as Record<string, SheetCell>)[
          String(col)
        ];
      }
    });
  });
  for (let row = dataStart + kept.length; row <= dataEnd; row++) {
    for (let i = 0; i < table.columns.length; i++) {
      const col = table.range.startColumn + i;
      if (sheet.cellData[String(row)]) {
        delete (sheet.cellData[String(row)] as Record<string, SheetCell>)[String(col)];
      }
    }
  }
  table.range.endRow -= removed;
  writeTotals(sheet, table);
  const refreshed = refresh(next, table.name);
  return { ...refreshed, removed };
}

/* ------------------------------------------------------------------ */
/* Structured references                                               */
/* ------------------------------------------------------------------ */

function unescapeColumnName(name: string): string {
  return name.replace(/'([[\]@#'])/g, '$1').trim();
}
function sheetQualifier(sheetName: string): string {
  return /^[A-Za-z_][A-Za-z0-9_.]*$/.test(sheetName)
    ? `${sheetName}!`
    : `'${sheetName.replace(/'/g, "''")}'!`;
}
function a1Range(sheetName: string, range: SheetRange): string {
  const start = `$${columnLetters(range.startColumn)}$${range.startRow + 1}`;
  const end = `$${columnLetters(range.endColumn)}$${range.endRow + 1}`;
  return `${sheetQualifier(sheetName)}${start === end ? start : `${start}:${end}`}`;
}

/** Read a [...] group starting at `at` (which points at '['). */
function readBracket(src: string, at: number): { inner: string; end: number } | null {
  let depth = 0;
  for (let i = at; i < src.length; i++) {
    const ch = src[i] as string;
    if (ch === "'" && i + 1 < src.length && "[]@#'".includes(src[i + 1] as string)) {
      i++;
      continue;
    }
    if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) return { inner: src.slice(at + 1, i), end: i + 1 };
    }
  }
  return null;
}

/** Split a bracket spec on top-level ',' or ':' separators. */
function splitSpec(inner: string): { parts: string[]; separator: string } {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  let separator = '';
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i] as string;
    if (ch === "'" && i + 1 < inner.length && "[]@#'".includes(inner[i + 1] as string)) {
      current += ch + inner[i + 1];
      i++;
      continue;
    }
    if (ch === '[') depth++;
    if (ch === ']') depth--;
    if (depth === 0 && (ch === ',' || ch === ':')) {
      parts.push(current);
      separator = ch;
      current = '';
      continue;
    }
    current += ch;
  }
  parts.push(current);
  return { parts: parts.map((p) => p.trim()), separator };
}
function unwrapBracket(part: string): string {
  const trimmed = part.trim();
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    return unwrapBracket(trimmed.slice(1, -1));
  }
  return trimmed;
}

type TableItem = 'all' | 'data' | 'headers' | 'totals' | 'thisRow';
function resolveSpec(
  sheet: SheetWorksheet,
  table: SheetTable,
  inner: string,
  currentRow: number | undefined,
): string {
  const fail = (): never => {
    throw new Error('#REF!');
  };
  let item: TableItem = 'data';
  let columnFrom: string | undefined;
  let columnTo: string | undefined;
  const spec = inner.trim();
  const applyItem = (raw: string): boolean => {
    const value = unwrapBracket(raw).trim().toLowerCase();
    if (value === '#all') item = 'all';
    else if (value === '#data') item = 'data';
    else if (value === '#headers') item = 'headers';
    else if (value === '#totals') item = 'totals';
    else if (value === '#this row' || value === '@') item = 'thisRow';
    else return false;
    return true;
  };
  if (spec.startsWith('@') && !spec.startsWith('@[')) {
    item = 'thisRow';
    columnFrom = unescapeColumnName(spec.slice(1));
  } else if (spec.startsWith('@[')) {
    item = 'thisRow';
    columnFrom = unescapeColumnName(unwrapBracket(spec.slice(1)));
  } else if (spec.startsWith('[')) {
    const { parts, separator } = splitSpec(spec);
    if (separator === ':') {
      columnFrom = unescapeColumnName(unwrapBracket(parts[0] as string));
      columnTo = unescapeColumnName(unwrapBracket(parts[1] as string));
    } else {
      for (const part of parts) {
        if (applyItem(part)) continue;
        const value = unwrapBracket(part);
        if (value.startsWith('@')) {
          item = 'thisRow';
          const rest = value.slice(1).trim();
          if (rest) columnFrom = unescapeColumnName(unwrapBracket(rest));
        } else if (columnFrom === undefined) {
          columnFrom = unescapeColumnName(value);
        } else {
          columnTo = unescapeColumnName(value);
        }
      }
    }
  } else if (!applyItem(spec)) {
    columnFrom = unescapeColumnName(spec);
  }
  const dataStart = table.range.startRow + (table.headerRow ? 1 : 0);
  const dataEnd = table.range.endRow - (table.totalRow ? 1 : 0);
  let startRow: number;
  let endRow: number;
  switch (item) {
    case 'all':
      startRow = table.range.startRow;
      endRow = table.range.endRow;
      break;
    case 'headers':
      if (!table.headerRow) fail();
      startRow = endRow = table.range.startRow;
      break;
    case 'totals':
      if (!table.totalRow) fail();
      startRow = endRow = table.range.endRow;
      break;
    case 'thisRow':
      if (
        currentRow === undefined ||
        currentRow < table.range.startRow ||
        currentRow > table.range.endRow
      ) {
        fail();
      }
      startRow = endRow = currentRow as number;
      break;
    default:
      startRow = dataStart;
      endRow = dataEnd;
  }
  let startColumn = table.range.startColumn;
  let endColumn = table.range.endColumn;
  if (columnFrom !== undefined) {
    const from = table.columns.findIndex((c) => sameName(c.name, columnFrom as string));
    if (from < 0) fail();
    const to = columnTo
      ? table.columns.findIndex((c) => sameName(c.name, columnTo as string))
      : from;
    if (to < 0) fail();
    startColumn = table.range.startColumn + Math.min(from, to);
    endColumn = table.range.startColumn + Math.max(from, to);
  }
  return a1Range(sheet.name, { startRow, endRow, startColumn, endColumn });
}

/**
 * Expand structured references (`Table[Column]`, `Table[@Column]`,
 * `Table[#Totals]`, `[@Column]`, bare `Table`) to sheet-qualified A1
 * ranges for the calc parser. Throws Error('#REF!') on unknown
 * table/column. String literals are left untouched.
 */
export function expandStructuredReferences(
  formula: string,
  workbook: SheetWorkbook,
  sheetId: string,
  currentRow?: number,
): string {
  if (!formula.includes('[') && !allTables(workbook).length) return formula;
  const tables = allTables(workbook);
  if (!tables.length) return formula;
  const currentSheet = workbook.sheets[sheetId];
  let out = '';
  let i = 0;
  while (i < formula.length) {
    const ch = formula[i] as string;
    if (ch === '"') {
      let j = i + 1;
      while (j < formula.length) {
        if (formula[j] === '"') {
          if (formula[j + 1] === '"') j += 2;
          else break;
        } else j++;
      }
      out += formula.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    // Standalone [@Column] / [@[Column]] inside a table.
    if (ch === '[' && formula[i + 1] === '@') {
      const bracket = readBracket(formula, i);
      if (bracket && currentSheet && currentRow !== undefined) {
        const owner = currentSheet.tables.find(
          (t) => currentRow >= t.range.startRow && currentRow <= t.range.endRow,
        );
        if (owner) {
          out += resolveSpec(currentSheet, owner, bracket.inner, currentRow);
          i = bracket.end;
          continue;
        }
      }
      throw new Error('#REF!');
    }
    const ident = /^[A-Za-z_\\][A-Za-z0-9_.?\\]*/.exec(formula.slice(i));
    if (ident) {
      const name = ident[0];
      const after = i + name.length;
      const found = tables.find(({ table }) => sameName(table.name, name));
      if (found && formula[after] === '[') {
        const bracket = readBracket(formula, after);
        if (!bracket) throw new Error('#REF!');
        out += resolveSpec(found.sheet, found.table, bracket.inner, currentRow);
        i = bracket.end;
        continue;
      }
      if (found && formula[after] !== '(') {
        out += resolveSpec(found.sheet, found.table, '#Data', currentRow);
        i = after;
        continue;
      }
      out += name;
      i = after;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { insertRows } from '../insert-rows';
import { parseA1Range } from '../parse-a1-range';
import { columnLetters, type SheetTable, type SheetWorkbook } from '../sheet-model';
import { allTables } from './all-tables';
import { cellAt } from './cell-at';
import { clone } from './clone';
import { nextTableName } from './next-table-name';
import { overlaps } from './overlaps';
import type { CreateTableOptions, TableInfo } from './part-01';
import { pickSheet } from './pick-sheet';
import { refresh } from './refresh';
import { repairHeaders } from './repair-headers';
import { setCell } from './set-cell';
import { validateTableName } from './validate-table-name';

export function createTable(
  workbook: SheetWorkbook,
  options: CreateTableOptions,
): { workbook: SheetWorkbook; table: TableInfo } {
  const parsed = parseA1Range(options.range);
  if (!parsed) throw new Error(`Invalid range: ${options.range}`);
  if (
    parsed.endRow - parsed.startRow > 1_000_000 ||
    parsed.endColumn - parsed.startColumn > 16_383
  ) {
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
  const name = options.name ? validateTableName(next, options.name) : nextTableName(next);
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
      ...omitUndefined(options.options ?? {}),
    },
    columns: headers.map((header) => ({ name: header })),
  };
  sheet.tables.push(table);
  sheet.rowCount = Math.max(sheet.rowCount, range.endRow + 1);
  sheet.columnCount = Math.max(sheet.columnCount, range.endColumn + 1);
  return refresh(next, name);
}

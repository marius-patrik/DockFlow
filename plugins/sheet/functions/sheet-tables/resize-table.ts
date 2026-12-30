import { parseA1Range } from '../parse-a1-range';
import type { SheetWorkbook } from '../sheet-model';
import { cellAt } from './cell-at';
import { clone } from './clone';
import { findTable } from './find-table';
import { overlaps } from './overlaps';
import type { TableInfo } from './part-01';
import { refresh } from './refresh';
import { repairHeaders } from './repair-headers';
import { setCell } from './set-cell';
import { writeTotals } from './write-totals';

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

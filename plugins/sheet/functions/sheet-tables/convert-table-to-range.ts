import { formatA1Range } from '../format-a1-range';
import type { SheetWorkbook } from '../sheet-model';
import { clone } from './clone';
import { findTable } from './find-table';
import { overlaps } from './overlaps';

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

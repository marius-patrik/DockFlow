import { applyTableStyle } from '../apply-table-style';
import { formatA1Range } from '../format-a1-range';
import type { SheetTable, SheetWorkbook, SheetWorksheet } from '../sheet-model';
import type { TableStyleOptions } from '../sheet-styles';
import { overlaps } from './overlaps';
import { pickSheet } from './pick-sheet';

/** Re-apply the bound style + filter state after any table change. */
export function restyle(
  workbook: SheetWorkbook,
  sheet: SheetWorksheet,
  table: SheetTable,
): SheetWorkbook {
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

import { formatA1Range } from '../format-a1-range';
import type { SheetTable, SheetWorksheet } from '../sheet-model';
import type { TableInfo } from './part-01';

export function tableInfo(sheet: SheetWorksheet, table: SheetTable): TableInfo {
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

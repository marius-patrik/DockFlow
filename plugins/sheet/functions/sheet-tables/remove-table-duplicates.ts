import type { SheetCell, SheetWorkbook } from '../sheet-model';
import { cellAt } from './cell-at';
import { clone } from './clone';
import { columnIndexOf } from './column-index-of';
import { findTable } from './find-table';
import type { TableInfo } from './part-01';
import { refresh } from './refresh';
import { setCell } from './set-cell';
import { writeTotals } from './write-totals';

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

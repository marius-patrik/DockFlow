import type { SheetCell, SheetWorkbook, SheetWorksheet } from '@dockflow/lib/sheet/sheet-model';
import { cellAt } from '@dockflow/lib/sheet/sheet-sort-filter-cell-at';
import { criteriaMatches } from '@dockflow/lib/sheet/sheet-sort-filter-criteria-matches';

export function reapplyFilter(workbook: SheetWorkbook, sheet: SheetWorksheet) {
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

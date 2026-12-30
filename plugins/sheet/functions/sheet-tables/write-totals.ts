import type { SheetTable, SheetWorksheet } from '../sheet-model';
import { cellAt } from './cell-at';
import { escapeColumnName } from './escape-column-name';
import { SUBTOTAL_CODES } from './part-01';
import { setCell } from './set-cell';

export function writeTotals(sheet: SheetWorksheet, table: SheetTable): void {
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

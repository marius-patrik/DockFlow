import type { SheetCell, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { compareCells } from './compare-cells';
import { cellAt } from './sheet-sort-filter-cell-at';
import { isBlank } from './sheet-sort-filter-is-blank';
import { pickSheet } from './sheet-sort-filter-pick-sheet';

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

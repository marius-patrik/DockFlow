import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseViewRange } from './parse-view-range';
import { activeSheetId } from './sheet-view-active-sheet-id';
import { sheetOrThrow } from './sheet-view-sheet-or-throw';

/** Status-bar selection summary: average / count / sum and friends. */
export function selectionSummary(
  workbook: SheetWorkbook,
  input: { sheetId?: string | undefined; selection: string },
) {
  const sheet = sheetOrThrow(workbook, activeSheetId(workbook, input.sheetId) ?? '');
  const range = parseViewRange(input.selection);
  let count = 0;
  let numbers = 0;
  let sum = 0;
  let min: number | null = null;
  let max: number | null = null;
  // Populated cells only: a full-grid selection must not scan every cell.
  for (const [rowKey, cells] of Object.entries(sheet.cellData)) {
    const r = Number(rowKey);
    if (r < range.startRow || r > range.endRow) continue;
    for (const [colKey, cell] of Object.entries(cells)) {
      const c = Number(colKey);
      if (c < range.startColumn || c > range.endColumn) continue;
      const value = cell?.v;
      if (value === undefined || value === null || value === '') continue;
      count++;
      if (typeof value === 'number') {
        numbers++;
        sum += value;
        min = min === null ? value : Math.min(min, value);
        max = max === null ? value : Math.max(max, value);
      }
    }
  }
  return {
    selection: input.selection.toUpperCase(),
    mode: 'ready' as const,
    count,
    numbers,
    sum,
    average: numbers ? sum / numbers : null,
    min,
    max,
  };
}

import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseA1Range } from './parse-a1-range';
import { clone } from './sheet-sort-filter-clone';
import { pickSheet } from './sheet-sort-filter-pick-sheet';
import { reapplyFilter } from './sheet-sort-filter-reapply-filter';

export function setAutoFilter(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string },
): { workbook: SheetWorkbook } {
  const range = parseA1Range(options.range);
  if (!range) return { workbook };
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  sheet.autoFilter = { range, criteria: sheet.autoFilter?.criteria ?? [] };
  reapplyFilter(next, sheet);
  return { workbook: next };
}

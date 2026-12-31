import { parseA1Range } from '@dockflow/lib/sheet/parse-a1-range';
import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { clone } from '@dockflow/lib/sheet/sheet-sort-filter-clone';
import { pickSheet } from '@dockflow/lib/sheet/sheet-sort-filter-pick-sheet';
import { reapplyFilter } from '@dockflow/lib/sheet/sheet-sort-filter-reapply-filter';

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

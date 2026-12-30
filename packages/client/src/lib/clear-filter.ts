import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { clone } from './sheet-sort-filter-clone';
import { pickSheet } from './sheet-sort-filter-pick-sheet';
import { reapplyFilter } from './sheet-sort-filter-reapply-filter';

export function clearFilter(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; column?: number | undefined },
): { workbook: SheetWorkbook } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  if (!sheet.autoFilter) return { workbook: next };
  sheet.autoFilter.criteria =
    options.column === undefined
      ? []
      : sheet.autoFilter.criteria.filter((c) => c.column !== options.column);
  reapplyFilter(next, sheet);
  return { workbook: next };
}

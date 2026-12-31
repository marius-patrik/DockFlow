import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { clone } from '@dockflow/lib/sheet/sheet-sort-filter-clone';
import { pickSheet } from '@dockflow/lib/sheet/sheet-sort-filter-pick-sheet';
import { reapplyFilter } from '@dockflow/lib/sheet/sheet-sort-filter-reapply-filter';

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

import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import type { SheetFilterCriteria } from '@dockflow/lib/sheet/sheet-sort-filter';
import { clone } from '@dockflow/lib/sheet/sheet-sort-filter-clone';
import { pickSheet } from '@dockflow/lib/sheet/sheet-sort-filter-pick-sheet';
import { reapplyFilter } from '@dockflow/lib/sheet/sheet-sort-filter-reapply-filter';

export function applyFilter(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; criteria: SheetFilterCriteria },
): { workbook: SheetWorkbook; visible: number; hidden: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  if (!sheet.autoFilter) return { workbook: next, visible: 0, hidden: 0 };
  sheet.autoFilter.criteria = [
    ...sheet.autoFilter.criteria.filter((c) => c.column !== options.criteria.column),
    { ...options.criteria, values: options.criteria.values ?? [] },
  ];
  return { workbook: next, ...reapplyFilter(next, sheet) };
}

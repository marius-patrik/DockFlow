import { clone } from '@dockflow/lib/sheet-sort-filter-clone';
import type { SheetWorkbook } from './sheet-model';
import type { SheetFilterCriteria } from './sheet-sort-filter';
import { pickSheet } from './sheet-sort-filter-pick-sheet';
import { reapplyFilter } from './sheet-sort-filter-reapply-filter';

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

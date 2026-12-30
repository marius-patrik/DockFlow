import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { clone } from './sheet-sort-filter-clone';

export function deleteCustomList(
  workbook: SheetWorkbook,
  name: string,
): { workbook: SheetWorkbook; deleted: boolean } {
  const target = name.trim().toLowerCase();
  if (!workbook.customLists.some((l) => l[0]?.toLowerCase() === target))
    return { workbook, deleted: false };
  const next = clone(workbook);
  next.customLists = next.customLists.filter((l) => l[0]?.toLowerCase() !== target);
  return { workbook: next, deleted: true };
}

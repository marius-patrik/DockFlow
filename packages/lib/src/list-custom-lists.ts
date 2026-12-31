import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import type { SheetCustomList } from '@dockflow/lib/sheet/sheet-sort-filter';

export function listCustomLists(workbook: SheetWorkbook): SheetCustomList[] {
  return workbook.customLists
    .filter((l) => l.length > 0 && l[0])
    .map((l) => ({ name: l[0] as string, entries: l.slice(1) }));
}

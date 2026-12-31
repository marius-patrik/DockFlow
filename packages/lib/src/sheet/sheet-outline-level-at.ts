import type { SheetWorksheet } from '@dockflow/lib/sheet/sheet-model';
import type { OutlineAxis } from '@dockflow/lib/sheet/sheet-outline';
import { levelsOf } from '@dockflow/lib/sheet/sheet-outline-levels-of';

export function levelAt(sheet: SheetWorksheet, axis: OutlineAxis, index: number): number {
  return levelsOf(sheet, axis)[String(index)] ?? 0;
}

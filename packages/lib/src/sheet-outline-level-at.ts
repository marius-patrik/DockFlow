import type { SheetWorksheet } from '@dockflow/lib/sheet-model';
import type { OutlineAxis } from '@dockflow/lib/sheet-outline';
import { levelsOf } from './sheet-outline-levels-of';

export function levelAt(sheet: SheetWorksheet, axis: OutlineAxis, index: number): number {
  return levelsOf(sheet, axis)[String(index)] ?? 0;
}

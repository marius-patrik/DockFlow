import type { SheetWorksheet } from '@dockflow/plugin-sheet/functions/sheet-model';
import { type OutlineAxis } from '@dockflow/plugin-sheet/functions/sheet-outline';
import { levelsOf } from './sheet-outline-levels-of';

export function levelAt(sheet: SheetWorksheet, axis: OutlineAxis, index: number): number {
  return levelsOf(sheet, axis)[String(index)] ?? 0;
}

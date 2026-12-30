import type { SheetWorksheet } from '@dockflow/plugin-sheet/functions/sheet-model';
import { OutlineAxis } from '@dockflow/plugin-sheet/functions/sheet-outline';

export function levelsOf(sheet: SheetWorksheet, axis: OutlineAxis): Record<string, number> {
  return axis === 'rows' ? sheet.outline.rowLevels : sheet.outline.columnLevels;
}

import type { SheetWorksheet } from '@dockflow/lib/sheet/sheet-model';
import type { OutlineAxis } from '@dockflow/lib/sheet/sheet-outline';

export function levelsOf(sheet: SheetWorksheet, axis: OutlineAxis): Record<string, number> {
  return axis === 'rows' ? sheet.outline.rowLevels : sheet.outline.columnLevels;
}

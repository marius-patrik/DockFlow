import type { SheetWorksheet } from './sheet-model';
import type { OutlineAxis } from './sheet-outline';

export function levelsOf(sheet: SheetWorksheet, axis: OutlineAxis): Record<string, number> {
  return axis === 'rows' ? sheet.outline.rowLevels : sheet.outline.columnLevels;
}

import { blankOutline, type SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { outlineInfo } from './outline-info';
import { clone } from './sheet-outline-clone';
import { levelsOf } from './sheet-outline-levels-of';
import { pickSheet } from './sheet-outline-pick-sheet';

export function clearOutline(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined } = {},
) {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  for (const axis of ['rows', 'columns'] as const) {
    const data = axis === 'rows' ? sheet.rowData : sheet.columnData;
    for (const key of Object.keys(levelsOf(sheet, axis))) {
      const entry = data[key];
      if (entry) delete entry.hd;
    }
  }
  sheet.outline = { ...blankOutline(), rowBreaks: sheet.outline.rowBreaks };
  return { workbook: next, info: outlineInfo(next, options) };
}

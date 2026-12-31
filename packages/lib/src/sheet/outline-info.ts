import { outlineGroups } from '@dockflow/lib/sheet/outline-groups';
import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { clone } from '@dockflow/lib/sheet/sheet-outline-clone';
import { pickSheet } from '@dockflow/lib/sheet/sheet-outline-pick-sheet';

export function outlineInfo(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined } = {},
) {
  const sheet = pickSheet(clone(workbook), options.sheetName);
  const rowGroups = outlineGroups(sheet, 'rows');
  const columnGroups = outlineGroups(sheet, 'columns');
  const maxOf = (levels: Record<string, number>) =>
    Object.values(levels).reduce((m, l) => Math.max(m, l), 0);
  return {
    sheet: sheet.name,
    settings: {
      summaryBelow: sheet.outline.summaryBelow,
      summaryRight: sheet.outline.summaryRight,
      showSymbols: sheet.outline.showSymbols,
    },
    rowGroups,
    columnGroups,
    maxRowLevel: maxOf(sheet.outline.rowLevels),
    maxColumnLevel: maxOf(sheet.outline.columnLevels),
    rowBreaks: [...sheet.outline.rowBreaks].sort((a, b) => a - b),
  };
}

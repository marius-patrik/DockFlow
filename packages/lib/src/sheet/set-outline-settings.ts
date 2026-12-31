import { outlineInfo } from '@dockflow/lib/sheet/outline-info';
import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { applyHidden } from '@dockflow/lib/sheet/sheet-outline-apply-hidden';
import { clone } from '@dockflow/lib/sheet/sheet-outline-clone';
import { pickSheet } from '@dockflow/lib/sheet/sheet-outline-pick-sheet';

export function setOutlineSettings(
  workbook: SheetWorkbook,
  options: {
    sheetName?: string | undefined;
    summaryBelow?: boolean | undefined;
    summaryRight?: boolean | undefined;
    showSymbols?: boolean | undefined;
  },
) {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  if (options.summaryBelow !== undefined) sheet.outline.summaryBelow = options.summaryBelow;
  if (options.summaryRight !== undefined) sheet.outline.summaryRight = options.summaryRight;
  if (options.showSymbols !== undefined) sheet.outline.showSymbols = options.showSymbols;
  applyHidden(sheet);
  return { workbook: next, info: outlineInfo(next, options) };
}

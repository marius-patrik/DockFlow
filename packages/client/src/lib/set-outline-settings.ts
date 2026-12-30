import { outlineInfo } from './outline-info';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { applyHidden } from './sheet-outline-apply-hidden';
import { clone } from './sheet-outline-clone';
import { pickSheet } from './sheet-outline-pick-sheet';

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

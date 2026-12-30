import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { clone } from './sheet-page-setup-clone';
import { pickSheet } from './sheet-page-setup-pick-sheet';

export function resetPageBreaks(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined } = {},
): { workbook: SheetWorkbook; removed: number } {
  const next = clone(workbook);
  const sheet = pickSheet(next, options.sheetName);
  const removed = sheet.outline.rowBreaks.length + sheet.pageSetup.columnBreaks.length;
  sheet.outline.rowBreaks = [];
  sheet.pageSetup.columnBreaks = [];
  return { workbook: next, removed };
}

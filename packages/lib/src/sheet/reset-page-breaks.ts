import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { clone } from '@dockflow/lib/sheet/sheet-page-setup-clone';
import { pickSheet } from '@dockflow/lib/sheet/sheet-page-setup-pick-sheet';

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

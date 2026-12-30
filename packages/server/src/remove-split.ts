import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { activeSheetId } from './sheet-view-active-sheet-id';

export function removeSplit(workbook: SheetWorkbook, input: { sheetId?: string | undefined }) {
  const sheetId = activeSheetId(workbook, input.sheetId) ?? '';
  delete workbook.view.splits[sheetId];
  return { workbook, sheetId };
}

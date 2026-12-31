import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { sheetViewOrThrow } from './sheet-view-sheet-view-or-throw';

export function deleteSheetView(workbook: SheetWorkbook, input: { id: string }) {
  sheetViewOrThrow(workbook, input.id);
  workbook.sheetViews = workbook.sheetViews.filter((v) => v.id !== input.id);
  if (workbook.view.activeSheetViewId === input.id) workbook.view.activeSheetViewId = undefined;
  return { workbook };
}

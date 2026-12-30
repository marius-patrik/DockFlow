import type { SheetViewMode, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { parseViewRange } from './parse-view-range';
import { activeSheetId } from './sheet-view-active-sheet-id';
import { sheetOrThrow } from './sheet-view-sheet-or-throw';
import { syncActiveWindow } from './sheet-view-sync-active-window';

export function setViewMode(
  workbook: SheetWorkbook,
  input: { mode: SheetViewMode; sheetId?: string | undefined; selection?: string | undefined },
) {
  if (input.sheetId) sheetOrThrow(workbook, input.sheetId);
  if (input.selection) parseViewRange(input.selection);
  workbook.view.mode = input.mode;
  if (input.sheetId) workbook.view.activeSheetId = input.sheetId;
  if (input.selection) workbook.view.selection = input.selection.toUpperCase();
  syncActiveWindow(workbook, activeSheetId(workbook, input.sheetId) ?? '', { mode: input.mode });
  return { workbook, view: workbook.view };
}

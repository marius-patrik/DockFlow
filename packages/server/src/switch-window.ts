import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { windowOrThrow } from './sheet-view-window-or-throw';

export function switchWindow(workbook: SheetWorkbook, input: { id: string }) {
  const win = windowOrThrow(workbook, input.id);
  win.hidden = false;
  workbook.view.activeWindowId = win.id;
  workbook.view.activeSheetId = win.sheetId;
  workbook.view.mode = win.mode;
  workbook.view.zooms[win.sheetId] = win.zoom;
  return { workbook, window: win };
}

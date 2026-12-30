import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { clone } from './sheet-view-clone';
import { sheetOrThrow } from './sheet-view-sheet-or-throw';
import { sheetViewOrThrow } from './sheet-view-sheet-view-or-throw';
import { syncActiveWindow } from './sheet-view-sync-active-window';

export function applySheetView(workbook: SheetWorkbook, input: { id: string }) {
  const view = sheetViewOrThrow(workbook, input.id);
  const sheet = sheetOrThrow(workbook, view.sheetId);
  sheet.autoFilter = view.autoFilter ? clone(view.autoFilter) : undefined;
  workbook.view.activeSheetId = view.sheetId;
  workbook.view.selection = view.selection;
  workbook.view.zooms[view.sheetId] = view.zoom;
  syncActiveWindow(workbook, view.sheetId, { zoom: view.zoom });
  workbook.view.activeSheetViewId = view.id;
  return { workbook, sheetView: view };
}

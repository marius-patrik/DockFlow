import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { clampZoom } from './clamp-zoom';
import { activeSheetId } from './sheet-view-active-sheet-id';
import { sheetOrThrow } from './sheet-view-sheet-or-throw';
import { syncActiveWindow } from './sheet-view-sync-active-window';

export function setZoom(
  workbook: SheetWorkbook,
  input: { sheetId?: string | undefined; zoom: number },
) {
  const sheetId = activeSheetId(workbook, input.sheetId) ?? '';
  sheetOrThrow(workbook, sheetId);
  const zoom = clampZoom(input.zoom);
  workbook.view.zooms[sheetId] = zoom;
  syncActiveWindow(workbook, sheetId, { zoom });
  return { workbook, sheetId, zoom };
}

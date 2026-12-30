import type { SheetViewMode, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

/** Sync the active window only when it shows the sheet being changed. */
export function syncActiveWindow(
  workbook: SheetWorkbook,
  sheetId: string,
  patch: { mode?: SheetViewMode; zoom?: number },
) {
  const win = workbook.windows.find((w) => w.id === workbook.view.activeWindowId);
  if (win && win.sheetId === sheetId) Object.assign(win, patch);
}

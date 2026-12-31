import type { SheetWorkbook, SheetWorkspace } from '@dockflow/plugin-sheet/functions/sheet-model';
import { clampZoom } from './clamp-zoom';
import { clone } from './sheet-view-clone';
import { sheetOrThrow } from './sheet-view-sheet-or-throw';

export function importWorkspace(workbook: SheetWorkbook, input: { workspace: SheetWorkspace }) {
  const workspace = clone(input.workspace);
  // Fail closed on references to sheets this workbook does not have,
  // rather than persisting a view state that crashes on first use.
  const referenced = [
    workspace.view.activeSheetId,
    ...workspace.customViews.map((v) => v.sheetId),
    ...workspace.sheetViews.map((v) => v.sheetId),
    ...workspace.windows.map((w) => w.sheetId),
  ].filter((id): id is string => Boolean(id));
  for (const id of referenced) sheetOrThrow(workbook, id);
  for (const sheetId of Object.keys(workspace.view.zooms)) {
    sheetOrThrow(workbook, sheetId);
    workspace.view.zooms[sheetId] = clampZoom(workspace.view.zooms[sheetId] ?? 0);
  }
  for (const view of [...workspace.customViews, ...workspace.sheetViews])
    view.zoom = clampZoom(view.zoom);
  for (const win of workspace.windows) win.zoom = clampZoom(win.zoom);
  if (!workspace.customViews.some((v) => v.id === workspace.view.activeCustomViewId))
    workspace.view.activeCustomViewId = undefined;
  if (!workspace.sheetViews.some((v) => v.id === workspace.view.activeSheetViewId))
    workspace.view.activeSheetViewId = undefined;
  if (!workspace.windows.some((w) => w.id === workspace.view.activeWindowId))
    workspace.view.activeWindowId = workspace.windows.find((w) => !w.hidden)?.id;
  workbook.view = workspace.view;
  workbook.customViews = workspace.customViews;
  workbook.sheetViews = workspace.sheetViews;
  workbook.windows = workspace.windows;
  return { workbook };
}

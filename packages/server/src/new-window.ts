import type {
  SheetWorkbook,
  SheetWorkbookWindow,
} from '@dockflow/plugin-sheet/functions/sheet-model';
import { activeSheetId } from './sheet-view-active-sheet-id';
import { sheetOrThrow } from './sheet-view-sheet-or-throw';
import { uid } from './sheet-view-uid';

export function newWindow(workbook: SheetWorkbook, input: { sheetId?: string | undefined } = {}) {
  const sheetId = activeSheetId(workbook, input.sheetId) ?? '';
  sheetOrThrow(workbook, sheetId);
  let suffix = workbook.windows.length + 1;
  while (workbook.windows.some((w) => w.title === `${workbook.name}:${suffix}`)) suffix++;
  const win: SheetWorkbookWindow = {
    id: uid('window'),
    title: `${workbook.name}:${suffix}`,
    sheetId,
    mode: workbook.view.mode,
    zoom: workbook.view.zooms[sheetId] ?? 100,
    hidden: false,
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    sideBySide: false,
    synchronousScrolling: false,
  };
  workbook.windows.push(win);
  workbook.view.activeWindowId = win.id;
  return { workbook, window: win };
}

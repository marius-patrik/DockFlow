import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { windowOrThrow } from './sheet-view-window-or-throw';

export function setWindowHidden(workbook: SheetWorkbook, input: { id: string; hidden: boolean }) {
  const win = windowOrThrow(workbook, input.id);
  if (input.hidden && workbook.windows.filter((w) => !w.hidden).length <= 1)
    throw new Error('Cannot hide the only visible window');
  win.hidden = input.hidden;
  if (input.hidden && workbook.view.activeWindowId === win.id)
    workbook.view.activeWindowId = workbook.windows.find((w) => !w.hidden)?.id;
  return { workbook, window: win };
}

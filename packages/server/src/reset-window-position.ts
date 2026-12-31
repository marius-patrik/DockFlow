import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function resetWindowPosition(workbook: SheetWorkbook) {
  for (const win of workbook.windows)
    Object.assign(win, {
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      sideBySide: false,
      synchronousScrolling: false,
    });
  return { workbook, windows: workbook.windows };
}

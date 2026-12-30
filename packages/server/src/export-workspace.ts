import type { SheetWorkbook, SheetWorkspace } from '@dockflow/plugin-sheet/functions/sheet-model';
import { clone } from './sheet-view-clone';

export function exportWorkspace(workbook: SheetWorkbook): { workspace: SheetWorkspace } {
  return {
    workspace: clone({
      view: workbook.view,
      customViews: workbook.customViews,
      sheetViews: workbook.sheetViews,
      windows: workbook.windows,
    }),
  };
}

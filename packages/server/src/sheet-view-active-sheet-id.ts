import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export const activeSheetId = (workbook: SheetWorkbook, sheetId?: string | undefined) =>
  sheetId ?? workbook.view.activeSheetId ?? workbook.sheetOrder[0];

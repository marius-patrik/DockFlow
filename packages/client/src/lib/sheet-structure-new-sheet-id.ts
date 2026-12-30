import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function newSheetId(workbook: SheetWorkbook): string {
  let id = `sheet-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
  while (workbook.sheets[id]) id = `${id}-x`;
  return id;
}

import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function cloneWorkbook(workbook: SheetWorkbook): SheetWorkbook {
  return structuredClone(workbook);
}

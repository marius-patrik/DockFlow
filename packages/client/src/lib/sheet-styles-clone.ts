import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function clone(workbook: SheetWorkbook): SheetWorkbook {
  return structuredClone(workbook);
}

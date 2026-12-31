import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';

export function clone(workbook: SheetWorkbook): SheetWorkbook {
  return structuredClone(workbook);
}

import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';

export function cloneWorkbook(workbook: SheetWorkbook): SheetWorkbook {
  return structuredClone(workbook);
}

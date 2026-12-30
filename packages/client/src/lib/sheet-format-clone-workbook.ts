import type { SheetWorkbook } from './sheet-model';

export function cloneWorkbook(workbook: SheetWorkbook): SheetWorkbook {
  return structuredClone(workbook);
}

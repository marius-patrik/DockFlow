import type { SheetWorkbook } from '../sheet-model';

export function clone(workbook: SheetWorkbook): SheetWorkbook {
  return structuredClone(workbook);
}

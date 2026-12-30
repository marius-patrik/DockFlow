import type { SheetWorkbook } from '@/lib/sheet-model';
import type { DataValidation } from './sheet-rule-edits';
import { withSheet } from './sheet-rule-edits-with-sheet';

export function addDataValidation(
  workbook: SheetWorkbook,
  sheetId: string,
  rule: DataValidation,
): SheetWorkbook {
  const sheet = workbook.sheets[sheetId];
  if (!sheet) return workbook;
  return withSheet(workbook, sheetId, {
    dataValidations: [...sheet.dataValidations, rule],
  });
}

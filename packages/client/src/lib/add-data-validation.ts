import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import type { DataValidation } from '@dockflow/plugin-sheet/functions/sheet-rule-edits';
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

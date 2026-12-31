import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import type { DataValidation } from '@dockflow/lib/sheet/sheet-rule-edits';
import { withSheet } from '@dockflow/lib/sheet-rule-edits-with-sheet';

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

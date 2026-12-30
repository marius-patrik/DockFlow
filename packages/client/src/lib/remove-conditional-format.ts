import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { withSheet } from './sheet-rule-edits-with-sheet';

export function removeConditionalFormat(
  workbook: SheetWorkbook,
  sheetId: string,
  index: number,
): SheetWorkbook {
  const sheet = workbook.sheets[sheetId];
  if (!sheet) return workbook;
  return withSheet(workbook, sheetId, {
    conditionalFormats: sheet.conditionalFormats.filter((_, i) => i !== index),
  });
}

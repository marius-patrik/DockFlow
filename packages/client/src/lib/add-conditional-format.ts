import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { type ConditionalFormat } from '@dockflow/plugin-sheet/functions/sheet-rule-edits';
import { withSheet } from './sheet-rule-edits-with-sheet';

export function addConditionalFormat(
  workbook: SheetWorkbook,
  sheetId: string,
  rule: ConditionalFormat,
): SheetWorkbook {
  const sheet = workbook.sheets[sheetId];
  if (!sheet) return workbook;
  const priority = sheet.conditionalFormats.reduce((m, r) => Math.max(m, r.priority), 0) + 1;
  return withSheet(workbook, sheetId, {
    conditionalFormats: [...sheet.conditionalFormats, { ...rule, priority }],
  });
}

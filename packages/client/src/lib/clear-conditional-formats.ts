import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { withSheet } from './sheet-rule-edits-with-sheet';

export function clearConditionalFormats(workbook: SheetWorkbook, sheetId: string): SheetWorkbook {
  return withSheet(workbook, sheetId, { conditionalFormats: [] });
}

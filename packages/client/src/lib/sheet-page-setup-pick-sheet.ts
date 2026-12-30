import {
  blankOutline,
  blankPageSetup,
  type SheetWorkbook,
  type SheetWorksheet,
} from '@dockflow/plugin-sheet/functions/sheet-model';

export function pickSheet(workbook: SheetWorkbook, sheetName?: string | undefined): SheetWorksheet {
  const sheet =
    (sheetName &&
      Object.values(workbook.sheets).find(
        (s) => s.name.toLowerCase() === sheetName.toLowerCase(),
      )) ||
    workbook.sheets[workbook.sheetOrder[0] as string];
  if (!sheet) throw new Error('Workbook has no sheets');
  if (sheetName && sheet.name.toLowerCase() !== sheetName.toLowerCase())
    throw new Error(`Sheet not found: ${sheetName}`);
  sheet.pageSetup ??= blankPageSetup();
  sheet.outline ??= blankOutline();
  return sheet;
}

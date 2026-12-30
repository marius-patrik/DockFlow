import type { SheetWorkbook, SheetWorksheet } from '../sheet-model';
import { sameName } from './same-name';

export function pickSheet(workbook: SheetWorkbook, sheetName?: string): SheetWorksheet {
  const sheet = sheetName
    ? Object.values(workbook.sheets).find((s) => sameName(s.name, sheetName))
    : workbook.sheets[workbook.sheetOrder[0] as string];
  if (!sheet) throw new Error(`Sheet not found: ${sheetName ?? '(first)'}`);
  return sheet;
}

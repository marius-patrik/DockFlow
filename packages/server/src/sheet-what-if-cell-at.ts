import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { ParsedRef } from './sheet-what-if';

export function cellAt(workbook: SheetWorkbook, at: ParsedRef) {
  return workbook.sheets[at.sheetId]?.cellData[String(at.row)]?.[String(at.col)];
}

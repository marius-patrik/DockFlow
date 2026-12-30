import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { sameName } from './sheet-cell-styles-same-name';

export function isDeletedBuiltIn(workbook: SheetWorkbook, name: string): boolean {
  return workbook.deletedBuiltInCellStyles.some((deleted) => sameName(deleted, name));
}

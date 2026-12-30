import { sameName } from './sheet-cell-styles-same-name';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function isDeletedBuiltIn(workbook: SheetWorkbook, name: string): boolean {
  return workbook.deletedBuiltInCellStyles.some((deleted) => sameName(deleted, name));
}

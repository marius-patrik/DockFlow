import type { SheetCellStyle, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { builtInStyle } from './sheet-cell-styles-built-in-style';
import { isDeletedBuiltIn } from './sheet-cell-styles-is-deleted-built-in';
import { sameName } from './sheet-cell-styles-same-name';

/** Definition visible in this workbook: materialised def, else built-in. */
export function findCellStyle(workbook: SheetWorkbook, name: string): SheetCellStyle | undefined {
  const defined = workbook.cellStyles.find((style) => sameName(style.name, name));
  if (defined) return defined;
  if (isDeletedBuiltIn(workbook, name)) return undefined;
  return builtInStyle(name);
}

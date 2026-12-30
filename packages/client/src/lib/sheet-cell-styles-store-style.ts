import type { SheetCellStyle, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { sameName } from './sheet-cell-styles-same-name';
import { styleFormat } from './sheet-cell-styles-style-format';

/** Store a definition with `format`/`patch` mirrored; clears any tombstone. */
export function storeStyle(workbook: SheetWorkbook, style: SheetCellStyle): SheetCellStyle {
  const format = styleFormat(style);
  style.format = format;
  style.patch = structuredClone(format) as Record<string, unknown>;
  workbook.deletedBuiltInCellStyles = workbook.deletedBuiltInCellStyles.filter(
    (deleted) => !sameName(deleted, style.name),
  );
  return style;
}

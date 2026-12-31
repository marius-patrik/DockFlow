import { applyCellFormat } from '@dockflow/lib/sheet/apply-cell-format';
import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { findStyle } from '@dockflow/lib/sheet/sheet-styles-find-style';

export function applyCellStyle(
  workbook: SheetWorkbook,
  options: { sheetName?: string | undefined; range: string; styleName: string },
): { workbook: SheetWorkbook; formatted: number; styleName: string } {
  const style = findStyle(workbook, options.styleName);
  const result = applyCellFormat(workbook, {
    sheetName: options.sheetName,
    range: options.range,
    format: style.patch,
  });
  return { ...result, styleName: style.name };
}

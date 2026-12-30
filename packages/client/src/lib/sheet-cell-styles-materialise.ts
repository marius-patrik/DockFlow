import { MAX_CELL_STYLES } from '@dockflow/plugin-sheet/functions/sheet-cell-styles';
import { sameName } from './sheet-cell-styles-same-name';
import { storeStyle } from './sheet-cell-styles-store-style';
import type { SheetCellStyle, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

/** Ensure a definition is materialised in workbook.cellStyles; returns it. */
export function materialise(workbook: SheetWorkbook, style: SheetCellStyle): SheetCellStyle {
  const existing = workbook.cellStyles.find((s) => sameName(s.name, style.name));
  if (existing) return existing;
  if (workbook.cellStyles.length >= MAX_CELL_STYLES) {
    throw new Error(`Workbook already has ${MAX_CELL_STYLES} cell styles`);
  }
  const copy = storeStyle(workbook, structuredClone(style));
  workbook.cellStyles.push(copy);
  return copy;
}

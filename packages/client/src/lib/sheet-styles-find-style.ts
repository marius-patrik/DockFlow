import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import type { CellStyleEntry } from '@dockflow/plugin-sheet/functions/sheet-styles';
import { cellStyleCatalogue } from './sheet-styles-cell-style-catalogue';
import { sameName } from './sheet-styles-same-name';

export function findStyle(workbook: SheetWorkbook, styleName: string): CellStyleEntry {
  const found = cellStyleCatalogue(workbook).styles.find((s) => sameName(s.name, styleName));
  if (!found) throw new Error(`Cell style not found: ${styleName}`);
  return found;
}

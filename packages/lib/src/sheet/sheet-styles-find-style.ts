import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import type { CellStyleEntry } from '@dockflow/lib/sheet/sheet-styles';
import { cellStyleCatalogue } from '@dockflow/lib/sheet/sheet-styles-cell-style-catalogue';
import { sameName } from '@dockflow/lib/sheet/sheet-styles-same-name';

export function findStyle(workbook: SheetWorkbook, styleName: string): CellStyleEntry {
  const found = cellStyleCatalogue(workbook).styles.find((s) => sameName(s.name, styleName));
  if (!found) throw new Error(`Cell style not found: ${styleName}`);
  return found;
}

import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { BUILTIN_CELL_STYLES } from '@dockflow/lib/sheet/sheet-styles';
import { clone } from '@dockflow/lib/sheet/sheet-styles-clone';
import { sameName } from '@dockflow/lib/sheet/sheet-styles-same-name';

export function deleteCellStyle(
  workbook: SheetWorkbook,
  options: { styleName: string },
): { workbook: SheetWorkbook; deleted: string; restoredBuiltin: boolean } {
  const next = clone(workbook);
  const index = next.cellStyles.findIndex((c) => sameName(c.name, options.styleName));
  if (index < 0) {
    if (BUILTIN_CELL_STYLES.some((b) => sameName(b.name, options.styleName))) {
      throw new Error(`Built-in style cannot be deleted: ${options.styleName}`);
    }
    throw new Error(`Cell style not found: ${options.styleName}`);
  }
  const [removed] = next.cellStyles.splice(index, 1);
  return {
    workbook: next,
    deleted: removed?.name ?? options.styleName,
    restoredBuiltin: BUILTIN_CELL_STYLES.some((b) => sameName(b.name, options.styleName)),
  };
}

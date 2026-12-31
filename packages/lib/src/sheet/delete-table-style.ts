import type { SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { BUILTIN_TABLE_STYLES } from '@dockflow/lib/sheet/sheet-styles';
import { clone } from '@dockflow/lib/sheet/sheet-styles-clone';
import { sameName } from '@dockflow/lib/sheet/sheet-styles-same-name';

export function deleteTableStyle(
  workbook: SheetWorkbook,
  options: { name: string },
): { workbook: SheetWorkbook; deleted: string } {
  const next = clone(workbook);
  const index = next.tableStyles.findIndex((c) => sameName(c.name, options.name));
  if (index < 0) {
    if (BUILTIN_TABLE_STYLES.some((s) => sameName(s.name, options.name))) {
      throw new Error(`Built-in table style cannot be deleted: ${options.name}`);
    }
    throw new Error(`Table style not found: ${options.name}`);
  }
  const [removed] = next.tableStyles.splice(index, 1);
  return { workbook: next, deleted: removed?.name ?? options.name };
}

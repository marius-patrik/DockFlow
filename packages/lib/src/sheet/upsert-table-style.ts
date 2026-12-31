import type { SheetTableStyle, SheetWorkbook } from '@dockflow/lib/sheet/sheet-model';
import { BUILTIN_TABLE_STYLES } from '@dockflow/lib/sheet/sheet-styles';
import { clone } from '@dockflow/lib/sheet/sheet-styles-clone';
import { sameName } from '@dockflow/lib/sheet/sheet-styles-same-name';

export function upsertTableStyle(
  workbook: SheetWorkbook,
  options: SheetTableStyle,
): { workbook: SheetWorkbook; style: SheetTableStyle } {
  const name = options.name.trim();
  if (!name) throw new Error('Table style name is required');
  if (BUILTIN_TABLE_STYLES.some((s) => sameName(s.name, name))) {
    throw new Error(`Built-in table style cannot be redefined: ${name}`);
  }
  const next = clone(workbook);
  const entry: SheetTableStyle = { ...options, name };
  const index = next.tableStyles.findIndex((c) => sameName(c.name, name));
  if (index >= 0) next.tableStyles[index] = entry;
  else next.tableStyles.push(entry);
  return { workbook: next, style: entry };
}

import { resolveStyle } from './sheet-clipboard-resolve-style';
import type { SheetCell, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function numberFormatStyle(
  workbook: SheetWorkbook,
  cell: SheetCell,
): Record<string, unknown> | undefined {
  const style = resolveStyle(workbook, cell);
  return style?.n ? { n: style.n } : undefined;
}

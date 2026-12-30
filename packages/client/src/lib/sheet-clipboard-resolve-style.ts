import type { SheetCell, SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function resolveStyle(
  workbook: SheetWorkbook,
  cell: SheetCell,
): Record<string, unknown> | undefined {
  if (!cell.s) return undefined;
  if (typeof cell.s === 'object') return structuredClone(cell.s);
  const style = workbook.styles[cell.s];
  return style && typeof style === 'object'
    ? structuredClone(style as Record<string, unknown>)
    : undefined;
}

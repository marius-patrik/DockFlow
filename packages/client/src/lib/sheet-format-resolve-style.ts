import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

export function resolveStyle(
  workbook: SheetWorkbook,
  cell: { s?: string | Record<string, unknown> | undefined } | undefined,
): Record<string, unknown> {
  if (!cell?.s) return {};
  if (typeof cell.s === 'string') {
    const found = workbook.styles[cell.s];
    return found && typeof found === 'object' ? { ...(found as Record<string, unknown>) } : {};
  }
  return { ...cell.s };
}

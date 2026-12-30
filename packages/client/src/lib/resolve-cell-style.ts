import { resolveStyle } from './sheet-format-resolve-style';
import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';

/** Resolve a cell's inline style object (style ids via workbook.styles). */
export function resolveCellStyle(
  workbook: SheetWorkbook,
  cell: { s?: string | Record<string, unknown> | undefined } | undefined,
): Record<string, unknown> {
  return resolveStyle(workbook, cell);
}

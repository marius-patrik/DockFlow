import type { SheetFormatPatch } from './sheet-format';
import { patchStyle } from './sheet-format-patch-style';

/** Apply a format patch to one resolved style object (single-cell range). */
export function patchCellStyleObject(
  style: Record<string, unknown>,
  format: SheetFormatPatch,
  row: number,
  column: number,
): Record<string, unknown> {
  const range = { startRow: row, startColumn: column, endRow: row, endColumn: column };
  return patchStyle(style, format, row, column, range);
}

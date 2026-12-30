import { adjustSpan } from './adjust-span';
import type { SheetRange } from '@dockflow/plugin-sheet/functions/sheet-a1-range';
import type { AxisEdit } from '@dockflow/plugin-sheet/functions/sheet-reference-rewrite';

/** Adjust a cell range under an edit; null when deleted entirely. */
export function adjustRange(range: SheetRange, edit: AxisEdit): SheetRange | null {
  if (edit.axis === 'row') {
    const rows = adjustSpan(range.startRow, range.endRow, range.startColumn, range.endColumn, edit);
    if (!rows) return null;
    return { ...range, startRow: rows[0], endRow: rows[1] };
  }
  const cols = adjustSpan(range.startColumn, range.endColumn, range.startRow, range.endRow, edit);
  if (!cols) return null;
  return { ...range, startColumn: cols[0], endColumn: cols[1] };
}

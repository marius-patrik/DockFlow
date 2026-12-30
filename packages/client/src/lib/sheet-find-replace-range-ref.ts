import { cellRef } from './cell-ref';
import type { SheetGoToTarget } from '@dockflow/plugin-sheet/functions/sheet-find-replace';

export function rangeRef(range: SheetGoToTarget['range']): string {
  const start = cellRef(range.startRow, range.startColumn);
  const end = cellRef(range.endRow, range.endColumn);
  return start === end ? start : `${start}:${end}`;
}

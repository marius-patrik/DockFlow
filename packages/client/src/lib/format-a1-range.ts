import { columnLetters } from '@dockflow/plugin-sheet/functions/sheet-model';
import type { SheetRange } from '@dockflow/plugin-sheet/functions/sheet-a1-range';

export function formatA1Range(range: SheetRange): string {
  const start = `${columnLetters(range.startColumn)}${range.startRow + 1}`;
  const end = `${columnLetters(range.endColumn)}${range.endRow + 1}`;
  return start === end ? start : `${start}:${end}`;
}

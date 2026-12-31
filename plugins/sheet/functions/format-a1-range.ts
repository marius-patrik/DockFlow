import type { SheetRange } from './sheet-a1-range';
import { columnLetters } from './sheet-model';

export function formatA1Range(range: SheetRange): string {
  const start = `${columnLetters(range.startColumn)}${range.startRow + 1}`;
  const end = `${columnLetters(range.endColumn)}${range.endRow + 1}`;
  return start === end ? start : `${start}:${end}`;
}

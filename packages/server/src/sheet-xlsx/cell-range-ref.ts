import { columnLetters } from '@dockflow/client/lib/sheet-model';

export function cellRangeRef(range: {
  startRow: number;
  startColumn: number;
  endRow: number;
  endColumn: number;
}) {
  return `${columnLetters(range.startColumn)}${range.startRow + 1}:${columnLetters(range.endColumn)}${range.endRow + 1}`;
}

import type { SheetRange } from '../sheet-a1-range';

export function overlaps(a: SheetRange, b: SheetRange): boolean {
  return (
    a.startRow <= b.endRow &&
    b.startRow <= a.endRow &&
    a.startColumn <= b.endColumn &&
    b.startColumn <= a.endColumn
  );
}

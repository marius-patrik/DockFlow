import type { SheetRange } from '@dockflow/plugin-sheet/functions/sheet-a1-range';

export function intersects(a: SheetRange, b: SheetRange): boolean {
  return (
    a.startRow <= b.endRow &&
    b.startRow <= a.endRow &&
    a.startColumn <= b.endColumn &&
    b.startColumn <= a.endColumn
  );
}

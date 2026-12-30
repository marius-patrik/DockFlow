import type { SheetCell } from '@dockflow/plugin-sheet/functions/sheet-model';

export function isBlank(cell: SheetCell | undefined): boolean {
  return !cell || cell.v === null || cell.v === undefined || cell.v === '';
}

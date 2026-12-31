import type { SheetCell } from '@dockflow/lib/sheet/sheet-model';

export function isBlank(cell: SheetCell | undefined): boolean {
  return !cell || cell.v === null || cell.v === undefined || cell.v === '';
}

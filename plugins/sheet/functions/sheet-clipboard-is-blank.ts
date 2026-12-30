import type { SheetCell } from './sheet-model';

export function isBlank(cell: SheetCell | undefined): boolean {
  return !cell || (cell.v === undefined && !cell.f && !cell.s);
}

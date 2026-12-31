import type { SheetCell } from '@dockflow/lib/sheet/sheet-model';

export function displayText(cell: SheetCell | undefined): string {
  if (!cell || cell.v === undefined || cell.v === null) return '';
  return String(cell.v);
}

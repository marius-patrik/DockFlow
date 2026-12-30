import type { SheetCell } from '@dockflow/plugin-sheet/functions/sheet-model';

export function cellText(cell: SheetCell, lookIn: 'values' | 'formulas'): string | null {
  if (lookIn === 'formulas' && cell.f) return cell.f.startsWith('=') ? cell.f : `=${cell.f}`;
  if (cell.v === undefined || cell.v === null) return null;
  return String(cell.v);
}

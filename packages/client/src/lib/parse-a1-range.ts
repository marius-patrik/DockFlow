import { columnIndex } from '@dockflow/plugin-sheet/functions/sheet-model';
import type { SheetRange } from '@dockflow/plugin-sheet/functions/sheet-a1-range';

function normalize(range: SheetRange): SheetRange | null {
  if (range.startRow < 0 || range.startColumn < 0) return null;
  return {
    startRow: Math.min(range.startRow, range.endRow),
    endRow: Math.max(range.startRow, range.endRow),
    startColumn: Math.min(range.startColumn, range.endColumn),
    endColumn: Math.max(range.startColumn, range.endColumn),
  };
}

/** Parse an A1 range ("B2", "B2:D9", "$B$2:$D$9", whole column "B:B", whole row "2:2"). */
export function parseA1Range(text: string): SheetRange | null {
  const cleaned = text.trim().replace(/\$/g, '').toUpperCase();
  const cell = /^([A-Z]{1,3})(\d+)$/;
  const colOnly = /^([A-Z]{1,3})$/;
  const rowOnly = /^(\d+)$/;
  const parts = cleaned.split(':');
  if (parts.length > 2 || parts.some((p) => !p)) return null;
  const [a, b = a] = parts as [string, string?];
  const ca = cell.exec(a);
  const cb = cell.exec(b);
  if (ca && cb) {
    return normalize({
      startColumn: columnIndex(ca[1] as string),
      startRow: Number(ca[2]) - 1,
      endColumn: columnIndex(cb[1] as string),
      endRow: Number(cb[2]) - 1,
    });
  }
  const cola = colOnly.exec(a);
  const colb = colOnly.exec(b);
  if (cola && colb) {
    return normalize({
      startColumn: columnIndex(cola[1] as string),
      startRow: 0,
      endColumn: columnIndex(colb[1] as string),
      endRow: 1_048_575,
    });
  }
  const rowa = rowOnly.exec(a);
  const rowb = rowOnly.exec(b);
  if (rowa && rowb) {
    return normalize({
      startColumn: 0,
      startRow: Number(rowa[1]) - 1,
      endColumn: 16_383,
      endRow: Number(rowb[1]) - 1,
    });
  }
  return null;
}

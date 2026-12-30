import { columnIndex } from '@dockflow/plugin-sheet/functions/sheet-model';

/** Column letter (A) or 1-based number to zero-based index, for panel input. */
export function columnFromInput(input: string): number {
  const trimmed = input.trim().toUpperCase();
  if (/^[A-Z]{1,3}$/.test(trimmed)) return columnIndex(trimmed);
  const n = Number(trimmed);
  return Number.isInteger(n) && n >= 1 ? n - 1 : 0;
}

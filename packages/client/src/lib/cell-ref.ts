import { columnLetters } from '@dockflow/plugin-sheet/functions/sheet-model';

export function cellRef(row: number, column: number): string {
  return `${columnLetters(column)}${row + 1}`;
}

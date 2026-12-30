import { columnLetters } from '@dockflow/plugin-sheet/functions/sheet-model';

export const refOf = (row: number, col: number) => `${columnLetters(col)}${row + 1}`;

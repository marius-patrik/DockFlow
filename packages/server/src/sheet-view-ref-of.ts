import { columnLetters } from '@dockflow/plugin-sheet/functions/sheet-model';

export const refOf = (row: number, column: number) => `${columnLetters(column)}${row + 1}`;

import { columnLetters } from '@dockflow/client/lib/sheet-model';

export const refOf = (row: number, column: number) => `${columnLetters(column)}${row + 1}`;

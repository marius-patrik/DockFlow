import { columnLetters } from '@dockflow/client/lib/sheet-model';

export const refOf = (row: number, col: number) => `${columnLetters(col)}${row + 1}`;

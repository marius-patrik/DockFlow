import type { MergedTodoRow } from './todo-table';

export const byPriorityThenFirst = (a: MergedTodoRow, b: MergedTodoRow) =>
  a.cells[1]!.localeCompare(b.cells[1]!) || a.first - b.first;

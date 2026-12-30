import { mergeTodoRowsWithSections } from './merge-todo-rows-with-sections';

export function mergeTodoRows(texts: string[]): string[][] {
  return mergeTodoRowsWithSections(texts).map((m) => m.cells);
}

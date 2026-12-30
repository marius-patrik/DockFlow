import { todoItemKey } from './todo-item-key';
import type { MergedTodoRow, TodoRow } from './todo-table';
import { byPriorityThenFirst } from './todo-table-by-priority-then-first';
import { finaliseRow } from './todo-table-finalise-row';
import { mergeVariantCells } from './todo-table-merge-variant-cells';
import { parseTodoRows } from './todo-table-parse-todo-rows';

/** Merge every variant of each item across the given texts into unique rows with sections. */
export function mergeTodoRowsWithSections(texts: string[]): MergedTodoRow[] {
  const groups = new Map<string, { rows: TodoRow[]; first: number }>();
  let seq = 0;
  for (const text of texts)
    for (const row of parseTodoRows(text)) {
      const key = todoItemKey(row.cells[0]!);
      const group = groups.get(key) ?? { rows: [], first: seq++ };
      group.rows.push(row);
      groups.set(key, group);
    }
  const merged = [...groups.values()].map(({ rows, first }) =>
    finaliseRow(mergeVariantCells(rows.map((r) => r.cells)), first, rows[0]!.section),
  );
  merged.sort(byPriorityThenFirst);
  return merged;
}

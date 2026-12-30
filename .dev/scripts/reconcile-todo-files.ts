import { mergeTodoRows } from './merge-todo-rows';
import { todoFileForRow } from './todo-file-for-row';
import { todoItemKey } from './todo-item-key';
import { parseTodoRows } from './todo-table-parse-todo-rows';

/**
 * Reconcile TODO/BACKLOG/DECISIONS as one set: duplicate items
 * across files merge into one row, marker rows re-home per the
 * section rule (editor-parity/later to BACKLOG, approval to
 * DECISIONS, everything else TODO whatever its priority),
 * numbers stay globally unique. Returns new text per path (only
 * paths whose content changes need writing). Headers preserved.
 */
export function reconcileTodoFiles(files: Record<string, string>): Record<string, string> {
  const paths = Object.keys(files);
  const origin = new Map<string, string>();
  for (const p of paths)
    for (const row of parseTodoRows(files[p] ?? '')) {
      const key = todoItemKey(row.cells[0] ?? '');
      if (!origin.has(key)) origin.set(key, p);
    }
  const merged = mergeTodoRows(paths.map((p) => files[p] ?? ''));
  const byPath = new Map<string, string[][]>(paths.map((p) => [p, []]));
  for (const cells of merged) {
    const home = todoFileForRow(
      cells,
      origin.get(todoItemKey(cells[0] ?? '')) ?? '.agents/TODO.md',
    );
    (byPath.get(home) ?? byPath.get(paths[0] ?? ''))?.push(cells);
  }
  const out: Record<string, string> = {};
  for (const p of paths) {
    const lines = (files[p] ?? '').split('\n');
    const headerEnd = lines.findIndex((l) => /^\| (?:# \| )?Item \|/.test(l));
    const header = (headerEnd >= 0 ? lines.slice(0, headerEnd) : lines).join('\n').trimEnd();
    const rows = (byPath.get(p) ?? []).map((c) => `| ${c.join(' | ')} |`);
    out[p] = [
      header,
      '',
      '| Item | Priority | Active | Branch | Files | Status/counts |',
      '|---|---|---|---|---|---|',
      ...rows,
      '',
    ].join('\n');
  }
  return out;
}

import { todoItemKey } from './todo-item-key';
import { todoItemName } from './todo-item-name';
import type { MergedTodoRow, TodoRow } from './todo-table';
import { byPriorityThenFirst } from './todo-table-by-priority-then-first';
import { finaliseRow } from './todo-table-finalise-row';
import { mergeStatusValues } from './todo-table-merge-status-values';
import { mergeVariantCells } from './todo-table-merge-variant-cells';
import { parseTodoRows } from './todo-table-parse-todo-rows';
import { unionValues } from './todo-table-union-values';

/**
 * Real 3-way row merge (ours, base, theirs), keyed by item: deletions
 * win over an unchanged other side, a changed other side survives a
 * deletion, and each cell takes the side that changed it (both sides
 * changed differently: field-wise union). The base itself contributes
 * no rows or cell values to the output.
 */
export function mergeTodoRowsThreeWay(
  oursText: string,
  baseText: string,
  theirsTexts: string[],
): MergedTodoRow[] {
  const byKey = (texts: string[]) => {
    const map = new Map<string, TodoRow[]>();
    for (const text of texts)
      for (const row of parseTodoRows(text)) {
        const key = todoItemKey(row.cells[0]!);
        map.set(key, [...(map.get(key) ?? []), row]);
      }
    return map;
  };
  const ours = byKey([oursText]);
  const base = byKey([baseText]);
  const theirs = byKey(theirsTexts);
  const collapse = (rows: TodoRow[]) => mergeVariantCells(rows.map((r) => r.cells));
  // Row identity ignores the sequential number: renumbering alone is
  // not a change that can resurrect a deleted row.
  const signature = (cells: string[]) => [todoItemName(cells), ...cells.slice(1)].join('\0');
  const keys = [...ours.keys(), ...[...theirs.keys()].filter((k) => !ours.has(k))];
  const merged: MergedTodoRow[] = [];
  keys.forEach((key, first) => {
    const o = ours.get(key);
    const t = theirs.get(key);
    const b = base.get(key);
    const hint = (o ?? t)![0]!.section;
    if (b && (!o || !t)) {
      const survivor = o ?? t;
      if (!survivor) return;
      const cells = collapse(survivor);
      if (signature(cells) === signature(collapse(b))) return;
      merged.push(finaliseRow(cells, first, hint));
      return;
    }
    if (!o || !t) {
      merged.push(finaliseRow(collapse((o ?? t)!), first, hint));
      return;
    }
    const oc = collapse(o);
    const tc = collapse(t);
    const bc = b ? collapse(b) : null;
    const cells = oc.map((value, i) => {
      const other = tc[i]!;
      if (i === 0 || value === other) return value;
      if (bc && value === bc[i]) return other;
      if (bc && other === bc[i]) return value;
      if (i === 1) return [value, other].sort()[0]!;
      if (i === 2) return value === 'yes' || other === 'yes' ? 'yes' : 'no';
      if (i === 5) return mergeStatusValues([value, other]);
      return unionValues([value, other]);
    });
    merged.push(finaliseRow(cells, first, hint));
  });
  merged.sort(byPriorityThenFirst);
  return merged;
}

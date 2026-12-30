import type { SheetWorkbook } from '@dockflow/plugin-sheet/functions/sheet-model';
import { directPrecedents } from './direct-precedents';
import { formulaCells } from './formula-cells';
import type { FormulaCellRef } from './sheet-calculation';
import { keyOf } from './sheet-calculation-key-of';

/**
 * Topological dependency order over formula cells (precedents first),
 * grouped into levels — the unit a parallel calculator consumes.
 * Cells in cycles land in `circular` in sheet order.
 */
export function dependencyOrder(wb: SheetWorkbook): {
  order: FormulaCellRef[];
  levels: string[][];
  circular: FormulaCellRef[];
} {
  const cells = formulaCells(wb);
  const byKey = new Map(cells.map((c) => [keyOf(c.sheetId, c.row, c.col), c]));
  const deps = new Map<string, Set<string>>();
  for (const cell of cells) {
    const set = new Set<string>();
    try {
      for (const p of directPrecedents(wb, cell.sheetId, cell.row, cell.formula).cells) {
        const k = keyOf(p.sheetId, p.row, p.col);
        if (byKey.has(k)) set.add(k);
      }
    } catch {
      // Unparseable formulas order as leaves; evaluation reports the error.
    }
    deps.set(keyOf(cell.sheetId, cell.row, cell.col), set);
  }
  const done = new Set<string>();
  const order: FormulaCellRef[] = [];
  const levels: string[][] = [];
  let remaining = cells.filter((c) => !done.has(keyOf(c.sheetId, c.row, c.col)));
  while (remaining.length) {
    const ready = remaining.filter((c) =>
      [...(deps.get(keyOf(c.sheetId, c.row, c.col)) ?? [])].every((d) => done.has(d)),
    );
    if (!ready.length) break;
    levels.push(ready.map((c) => `${c.sheet}!${c.ref}`));
    for (const cell of ready) {
      done.add(keyOf(cell.sheetId, cell.row, cell.col));
      order.push(cell);
    }
    remaining = cells.filter((c) => !done.has(keyOf(c.sheetId, c.row, c.col)));
  }
  return { order, levels, circular: remaining };
}

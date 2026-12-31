import type { DataModel } from '@dockflow/plugin-sheet/functions/sheet-data-model';

/** Filter-propagation path between two tables over active
 * relationships, or null when no active path joins them. Single
 * cross-filter propagates from the one side to the many side; both
 * propagates either way. Returns table names in path order. */
export function relationshipPath(
  model: DataModel,
  fromTable: string,
  toTable: string,
): string[] | null {
  const canonical = new Map(model.tables.map((table) => [table.name.toLowerCase(), table.name]));
  const start = canonical.get(fromTable.toLowerCase());
  const goal = canonical.get(toTable.toLowerCase());
  if (!start || !goal) return null;
  if (start === goal) return [start];
  const edges = new Map<string, string[]>();
  const link = (a: string, b: string) => edges.set(a, [...(edges.get(a) ?? []), b]);
  for (const rel of model.relationships) {
    if (!rel.active) continue;
    const many = canonical.get(rel.fromTable.toLowerCase());
    const one = canonical.get(rel.toTable.toLowerCase());
    if (!many || !one) continue;
    link(one, many);
    if (rel.crossFilter === 'both') link(many, one);
  }
  const queue: string[][] = [[start]];
  const seen = new Set([start]);
  while (queue.length > 0) {
    const path = queue.shift() as string[];
    const node = path[path.length - 1] as string;
    for (const next of edges.get(node) ?? []) {
      if (next === goal) return [...path, next];
      if (!seen.has(next)) {
        seen.add(next);
        queue.push([...path, next]);
      }
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* DAX evaluation + CUBE parsing (PLAN 86, calc half).                */
/*                                                                    */
/* `evaluateDax` evaluates the measure subset Data Tools needs over  */
/* in-memory table rows: aggregations (SUM/AVERAGE/MIN/MAX/COUNT/    */
/* COUNTA/DISTINCTCOUNT/COUNTROWS), DIVIDE, IF, CALCULATE with       */
/* column filters and ALL, measure references (cycle-refused) and    */
/* arithmetic. Filter context propagates from the one side of an     */
/* active relationship to the many side (both ways when the          */
/* relationship is bidirectional), matching `relationshipPath`.      */
/* Anything outside the subset is a named error, never a guess.      */

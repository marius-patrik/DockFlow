import { mergeStatusValues } from './todo-table-merge-status-values';
import { unionValues } from './todo-table-union-values';

/** Collapse duplicate variants of one item (same side) into one row. */
export function mergeVariantCells(cs: string[][]): string[] {
  const priorities = cs.map((c) => c[1] ?? '').filter((p) => /^P\d$/.test(p));
  return [
    cs[0]![0]!,
    priorities.sort()[0] ?? 'P2',
    cs.some((c) => c[2] === 'yes') ? 'yes' : 'no',
    unionValues(cs.map((c) => c[3] ?? '')),
    unionValues(cs.map((c) => c[4] ?? '')),
    mergeStatusValues(cs.map((c) => c[5] ?? '')),
  ];
}

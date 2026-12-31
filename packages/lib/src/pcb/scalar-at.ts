import type { SList } from '@dockflow/lib/pcb/sexpr';

/** Scalar value of `(head value)` or the nth item's value. */
export function scalarAt(node: SList, index: number): string | null {
  const item = node.items[index];
  return item && item.kind !== 'list' ? item.value : null;
}

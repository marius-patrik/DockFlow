import { scalarAt } from '@dockflow/lib/pcb/scalar-at';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export const num = (node: SList | undefined, index: number, fallback = 0): number => {
  const value = node ? Number(scalarAt(node, index)) : Number.NaN;
  return Number.isFinite(value) ? value : fallback;
};

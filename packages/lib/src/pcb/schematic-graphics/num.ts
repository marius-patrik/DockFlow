import { scalarAt } from '@dockflow/lib/pcb/scalar-at';
import type { SList } from '@dockflow/lib/pcb/sexpr';

// --- KiCad node parse/serialize -------------------------------------------
export const num = (node: SList | undefined, index: number, fallback = 0) => {
  const value = Number(node && scalarAt(node, index));
  return Number.isFinite(value) ? value : fallback;
};

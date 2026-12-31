import { scalarAt } from '@dockflow/lib/pcb/scalar-at';
import type { SList } from '@dockflow/lib/pcb/sexpr';

// --- .kicad_pcb parse / serialise ---------------------------------------------
export const num = (node: SList | undefined, index: number) =>
  Number(node && scalarAt(node, index)) || 0;

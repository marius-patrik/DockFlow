import { scalarAt } from '../scalar-at';
import type { SList } from '../sexpr';

// --- .kicad_pcb parse / serialise ---------------------------------------------
export const num = (node: SList | undefined, index: number) =>
  Number(node && scalarAt(node, index)) || 0;

import { childList } from '@dockflow/lib/pcb/child-list';
import { scalarAt } from '@dockflow/lib/pcb/scalar-at';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export const uuidOf = (node: SList, fallback: string) =>
  scalarAt(childList(node, 'uuid') ?? node, 1) ?? fallback;

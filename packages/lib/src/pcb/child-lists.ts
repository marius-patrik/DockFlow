import { headOf } from '@dockflow/lib/pcb/head-of';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function childLists(node: SList, head: string): SList[] {
  return node.items.filter((item): item is SList => headOf(item) === head);
}

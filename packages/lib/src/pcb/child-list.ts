import { childLists } from '@dockflow/lib/pcb/child-lists';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function childList(node: SList, head: string): SList | undefined {
  return childLists(node, head)[0];
}

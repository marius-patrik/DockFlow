import { childList } from '@dockflow/lib/pcb/child-list';
import { num } from '@dockflow/lib/pcb/schematic-graphics/num';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export const atOf = (node: SList): [number, number, number] => {
  const at = childList(node, 'at');
  return [num(at, 1), num(at, 2), num(at, 3)];
};

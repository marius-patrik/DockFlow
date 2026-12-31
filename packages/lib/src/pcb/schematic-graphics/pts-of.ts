import { childList } from '@dockflow/lib/pcb/child-list';
import { childLists } from '@dockflow/lib/pcb/child-lists';
import { num } from '@dockflow/lib/pcb/schematic-graphics/num';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export const ptsOf = (node: SList): Array<[number, number]> =>
  (childList(node, 'pts') ? childLists(childList(node, 'pts') as SList, 'xy') : []).map(
    (xy) => [num(xy, 1), num(xy, 2)] as [number, number],
  );

import { atom } from '@dockflow/lib/pcb/atom';
import { list } from '@dockflow/lib/pcb/list';
import { colorNode } from '@dockflow/lib/pcb/schematic-graphics/color-node';
import type { GraphicFill } from '@dockflow/lib/pcb/schematic-graphics/schematic-graphics-types';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function fillNode(fill?: GraphicFill): SList {
  return list(
    atom('fill'),
    list(atom('type'), atom(fill?.type ?? 'none')),
    ...(fill?.color ? [colorNode(fill.color)] : []),
  );
}

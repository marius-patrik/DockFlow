import { atom } from '@dockflow/lib/pcb/atom';
import { formatNumber } from '@dockflow/lib/pcb/format-number';
import { list } from '@dockflow/lib/pcb/list';
import { colorNode } from '@dockflow/lib/pcb/schematic-graphics/color-node';
import type { GraphicStroke } from '@dockflow/lib/pcb/schematic-graphics/schematic-graphics-types';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function strokeNode(stroke?: GraphicStroke): SList {
  return list(
    atom('stroke'),
    list(atom('width'), atom(formatNumber(stroke?.width ?? 0))),
    list(atom('type'), atom(stroke?.type ?? 'default')),
    ...(stroke?.color ? [colorNode(stroke.color)] : []),
  );
}

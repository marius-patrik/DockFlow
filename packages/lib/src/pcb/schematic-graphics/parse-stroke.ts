import { childList } from '@dockflow/lib/pcb/child-list';
import { scalarAt } from '@dockflow/lib/pcb/scalar-at';
import { colorHex } from '@dockflow/lib/pcb/schematic-graphics/color-hex';
import { num } from '@dockflow/lib/pcb/schematic-graphics/num';
import type { GraphicStroke } from '@dockflow/lib/pcb/schematic-graphics/schematic-graphics-types';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function parseStroke(node: SList): GraphicStroke | undefined {
  const stroke = childList(node, 'stroke');
  if (!stroke) return undefined;
  const color = colorHex(childList(stroke, 'color'));
  const type = scalarAt(childList(stroke, 'type') ?? stroke, 1);
  return {
    width: num(childList(stroke, 'width'), 1),
    ...(type ? { type } : {}),
    ...(color ? { color } : {}),
  };
}

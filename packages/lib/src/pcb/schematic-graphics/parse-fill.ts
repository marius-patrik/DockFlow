import { childList } from '@dockflow/lib/pcb/child-list';
import { scalarAt } from '@dockflow/lib/pcb/scalar-at';
import { colorHex } from '@dockflow/lib/pcb/schematic-graphics/color-hex';
import type { GraphicFill } from '@dockflow/lib/pcb/schematic-graphics/schematic-graphics-types';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function parseFill(node: SList): GraphicFill | undefined {
  const fill = childList(node, 'fill');
  if (!fill) return undefined;
  const type = scalarAt(childList(fill, 'type') ?? fill, 1);
  const color = colorHex(childList(fill, 'color'));
  return {
    ...(type === 'none' || type === 'outline' || type === 'background' || type === 'color'
      ? { type }
      : {}),
    ...(color ? { color } : {}),
  };
}

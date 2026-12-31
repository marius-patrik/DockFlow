import { atom } from '@dockflow/lib/pcb/atom';
import { formatNumber } from '@dockflow/lib/pcb/format-number';
import { list } from '@dockflow/lib/pcb/list';
import { colorNode } from '@dockflow/lib/pcb/schematic-graphics/color-node';
import {
  type GraphicTextStyle,
  SCHEMATIC_TEXT_FONT_SIZE_MM,
} from '@dockflow/lib/pcb/schematic-graphics/schematic-graphics-types';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function effectsNode(style: GraphicTextStyle): SList {
  const size = style.fontSize ?? SCHEMATIC_TEXT_FONT_SIZE_MM;
  return list(
    atom('effects'),
    list(
      atom('font'),
      list(atom('size'), atom(formatNumber(size)), atom(formatNumber(size))),
      ...(style.bold ? [list(atom('bold'), atom('yes'))] : []),
      ...(style.italic ? [list(atom('italic'), atom('yes'))] : []),
      ...(style.color ? [colorNode(style.color)] : []),
    ),
    list(atom('justify'), atom(style.justify ?? 'left')),
  );
}

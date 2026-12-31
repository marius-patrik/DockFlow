import { childList } from '@dockflow/lib/pcb/child-list';
import { scalarAt } from '@dockflow/lib/pcb/scalar-at';
import { colorHex } from '@dockflow/lib/pcb/schematic-graphics/color-hex';
import { num } from '@dockflow/lib/pcb/schematic-graphics/num';
import {
  type GraphicTextStyle,
  SCHEMATIC_TEXT_FONT_SIZE_MM,
} from '@dockflow/lib/pcb/schematic-graphics/schematic-graphics-types';
import type { SList } from '@dockflow/lib/pcb/sexpr';

export function parseEffects(node: SList): GraphicTextStyle {
  const effects = childList(node, 'effects');
  const font = effects ? childList(effects, 'font') : undefined;
  const size = font ? childList(font, 'size') : undefined;
  const justify = effects ? scalarAt(childList(effects, 'justify') ?? effects, 1) : null;
  const color = colorHex(font ? childList(font, 'color') : undefined);
  return {
    ...(size ? { fontSize: num(size, 1, SCHEMATIC_TEXT_FONT_SIZE_MM) } : {}),
    ...(font && childList(font, 'bold') ? { bold: true } : {}),
    ...(font && childList(font, 'italic') ? { italic: true } : {}),
    ...(color ? { color } : {}),
    ...(justify === 'left' || justify === 'center' || justify === 'right' ? { justify } : {}),
  };
}

import { childList } from '../child-list';
import { scalarAt } from '../scalar-at';
import type { SList } from '../sexpr';
import { colorHex } from './color-hex';
import { num } from './num';
import { type GraphicTextStyle, SCHEMATIC_TEXT_FONT_SIZE_MM } from './schematic-graphics-types';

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

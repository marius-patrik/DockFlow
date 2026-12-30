import { atom } from '../atom';
import { formatNumber } from '../format-number';
import { list } from '../list';
import type { SList } from '../sexpr';
import { colorNode } from './color-node';
import { type GraphicTextStyle, SCHEMATIC_TEXT_FONT_SIZE_MM } from './schematic-graphics-types';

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

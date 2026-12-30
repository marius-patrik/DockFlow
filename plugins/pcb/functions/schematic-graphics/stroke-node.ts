import { atom } from '../atom';
import { formatNumber } from '../format-number';
import { list } from '../list';
import type { SList } from '../sexpr';
import { colorNode } from './color-node';
import type { GraphicStroke } from './schematic-graphics-types';

export function strokeNode(stroke?: GraphicStroke): SList {
  return list(
    atom('stroke'),
    list(atom('width'), atom(formatNumber(stroke?.width ?? 0))),
    list(atom('type'), atom(stroke?.type ?? 'default')),
    ...(stroke?.color ? [colorNode(stroke.color)] : []),
  );
}

import { atom } from '../atom';
import { list } from '../list';
import type { SList } from '../sexpr';
import { colorNode } from './color-node';
import type { GraphicFill } from './schematic-graphics-types';

export function fillNode(fill?: GraphicFill): SList {
  return list(
    atom('fill'),
    list(atom('type'), atom(fill?.type ?? 'none')),
    ...(fill?.color ? [colorNode(fill.color)] : []),
  );
}

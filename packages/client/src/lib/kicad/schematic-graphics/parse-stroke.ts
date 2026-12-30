import { childList } from '../child-list';
import { scalarAt } from '../scalar-at';
import type { SList } from '../sexpr';
import { colorHex } from './color-hex';
import { num } from './num';
import type { GraphicStroke } from './schematic-graphics-types';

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

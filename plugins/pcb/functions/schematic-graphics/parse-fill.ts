import { childList } from '../child-list';
import { scalarAt } from '../scalar-at';
import type { SList } from '../sexpr';
import { colorHex } from './color-hex';
import type { GraphicFill } from './schematic-graphics-types';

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

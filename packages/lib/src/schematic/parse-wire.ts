import { childList } from '../child-list';
import { childLists } from '../child-lists';
import { scalarAt } from '../scalar-at';
import type { SList } from '../sexpr';
import { newUuid } from './new-uuid';
import type { Wire } from './schematic-types';
import { strokeColor } from './stroke-color';

export function parseWire(node: SList, head: 'wire' | 'bus'): Wire {
  const pts = childList(node, 'pts');
  const stroke = childList(node, 'stroke');
  const width = Number(scalarAt(childList(stroke ?? node, 'width') ?? node, 1));
  const color = strokeColor(node);
  return {
    uuid: scalarAt(childList(node, 'uuid') ?? node, 1) ?? newUuid(),
    points: (pts ? childLists(pts, 'xy') : []).map(
      (xy) => [Number(scalarAt(xy, 1)) || 0, Number(scalarAt(xy, 2)) || 0] as [number, number],
    ),
    ...(head === 'bus' ? { kind: 'bus' as const } : {}),
    ...(color ? { color } : {}),
    ...(width > 0 ? { width } : {}),
  };
}

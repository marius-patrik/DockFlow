import { childList } from '../child-list';
import { childLists } from '../child-lists';
import type { SList } from '../sexpr';
import { num } from './num';

export const ptsOf = (node: SList): Array<[number, number]> =>
  (childList(node, 'pts') ? childLists(childList(node, 'pts') as SList, 'xy') : []).map(
    (xy) => [num(xy, 1), num(xy, 2)] as [number, number],
  );

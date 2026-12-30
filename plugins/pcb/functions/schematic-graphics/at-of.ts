import { childList } from '../child-list';
import type { SList } from '../sexpr';
import { num } from './num';

export const atOf = (node: SList): [number, number, number] => {
  const at = childList(node, 'at');
  return [num(at, 1), num(at, 2), num(at, 3)];
};

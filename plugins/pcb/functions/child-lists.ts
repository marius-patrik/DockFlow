import { headOf } from './head-of';
import type { SList } from './sexpr';

export function childLists(node: SList, head: string): SList[] {
  return node.items.filter((item): item is SList => headOf(item) === head);
}

import { childLists } from './child-lists';
import type { SList } from './sexpr';

export function childList(node: SList, head: string): SList | undefined {
  return childLists(node, head)[0];
}

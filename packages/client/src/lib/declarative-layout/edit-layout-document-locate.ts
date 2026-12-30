import type { Located } from '@dockflow/plugin-layout/functions/declarative-layout/edit-layout-document';
import { childrenOf } from './edit-layout-document-children-of';
import { layoutNodeId } from './layout-node-id';
import { type LayoutNode } from './types';

export function locate(
  node: LayoutNode,
  path: string,
  parent: LayoutNode | null,
  index: number,
  id: string,
): Located | null {
  if (layoutNodeId(node, path) === id) return { node, path, parent, index };
  const kids = childrenOf(node);
  for (let i = 0; i < kids.length; i++) {
    const child = kids[i];
    if (!child) continue;
    const childPath = 'children' in node ? `${path}.children[${i}]` : `${path}.panes[${i}].node`;
    const found = locate(child, childPath, node, i, id);
    if (found) return found;
  }
  return null;
}

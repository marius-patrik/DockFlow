import { childrenOf } from '@dockflow/lib/declarative-layout/edit-layout-document-children-of';
import { layoutNodeId } from '@dockflow/lib/declarative-layout/layout-node-id';
import type { LayoutNode } from '@dockflow/lib/declarative-layout/types';
import type { Located } from '@dockflow/lib/layout/declarative-layout/edit-layout-document';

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

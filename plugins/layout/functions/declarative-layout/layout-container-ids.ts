import { layoutNodeId } from '@dockflow/lib/declarative-layout/layout-node-id';
import type { LayoutDocument, LayoutNode } from '@dockflow/lib/declarative-layout/types';

/** Every container id in the tree, in document order (drop targets). */
export function layoutContainerIds(document: LayoutDocument): string[] {
  const ids: string[] = [];
  const walk = (node: LayoutNode, path: string) => {
    if ('children' in node) {
      ids.push(layoutNodeId(node, path));
      node.children.forEach((child, i) => {
        walk(child, `${path}.children[${i}]`);
      });
    }
    if ('panes' in node) {
      node.panes.forEach((pane, i) => {
        walk(pane.node, `${path}.panes[${i}].node`);
      });
    }
  };
  walk(document.root, '$.root');
  return ids;
}

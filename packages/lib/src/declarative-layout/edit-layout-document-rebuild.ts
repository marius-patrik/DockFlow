import type { LayoutNode } from '@dockflow/lib/declarative-layout/types';

/** Rebuild the tree with `replace` applied to the node at `targetPath`. */
export function rebuild(
  node: LayoutNode,
  path: string,
  targetPath: string,
  replace: (node: LayoutNode) => LayoutNode | null,
): LayoutNode | null {
  if (path === targetPath) return replace(node);
  if ('children' in node) {
    const children: LayoutNode[] = [];
    node.children.forEach((child, i) => {
      const next = rebuild(child, `${path}.children[${i}]`, targetPath, replace);
      if (next) children.push(next);
    });
    return { ...node, children };
  }
  if ('panes' in node) {
    const panes = node.panes.flatMap((pane, i) => {
      const next = rebuild(pane.node, `${path}.panes[${i}].node`, targetPath, replace);
      return next ? [{ ...pane, node: next }] : [];
    });
    return { ...node, panes };
  }
  return node;
}

import type { LayoutNode } from '@dockflow/lib/declarative-layout/types';

export function childrenOf(node: LayoutNode): LayoutNode[] {
  if ('children' in node) return node.children;
  if ('panes' in node) return node.panes.map((pane) => pane.node);
  return [];
}

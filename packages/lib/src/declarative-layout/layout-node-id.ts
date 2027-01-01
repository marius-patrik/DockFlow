import type { LayoutNode } from './types';

/**
 * Stable node identity for the renderer and edit mode: an explicit
 * `id` wins; a missing id derives deterministically from the tree
 * path (`element@$.root.children[0]`), so re-rendering the same
 * document never remounts the shell (the v8 lesson) and edit
 * operations can address every node.
 * Contract: .agents/requirements/declarative-layout.md
 */
export function layoutNodeId(node: LayoutNode, path: string): string {
  if (node.id) return node.id;
  const kind =
    'element' in node
      ? node.element
      : 'container' in node
        ? node.container
        : 'split' in node
          ? `split-${node.split}`
          : 'window-area';
  return `${kind}@${path}`;
}

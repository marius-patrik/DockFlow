import type { TiptapNode } from '@dockflow/lib/document-types';

/** Walk every node in document order with its ancestor types. */
export function walkNodes(node: TiptapNode, visit: (node: TiptapNode) => void): void {
  visit(node);
  for (const child of node.content ?? []) walkNodes(child, visit);
}

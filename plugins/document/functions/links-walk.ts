import type { TiptapNode } from '@dockflow/lib/document-types';
import type { WalkState } from './links';

export function walk(
  node: TiptapNode,
  state: WalkState,
  visit: (node: TiptapNode, order: number) => void,
) {
  const order = state.order;
  state.order += 1;
  visit(node, order);
  for (const child of node.content ?? []) walk(child, state, visit);
}

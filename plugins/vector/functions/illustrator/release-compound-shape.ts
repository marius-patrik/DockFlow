import type { VectorNode } from './model';

/** Release a compound shape back to its editable operands. */
export function releaseCompoundShape(node: VectorNode): VectorNode[] | null {
  if (node.kind !== 'group' || !node.compoundShape) return null;
  return node.children;
}

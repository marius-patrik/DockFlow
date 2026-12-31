import type { VectorNode } from './model';

export function insertAt(nodes: VectorNode[], index: number, node: VectorNode): VectorNode[] {
  const next = [...nodes];
  next.splice(Math.min(index, next.length), 0, node);
  return next;
}

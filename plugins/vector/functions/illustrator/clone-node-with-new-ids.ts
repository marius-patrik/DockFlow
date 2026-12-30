import { newId, type VectorNode } from './model';

export function cloneNodeWithNewIds(node: VectorNode): VectorNode {
  const copy = structuredClone(node);
  const reid = (n: VectorNode): VectorNode => {
    n.id = newId(n.kind);
    if (n.kind === 'group') {
      n.children = n.children.map(reid);
      if (n.opacityMask) n.opacityMask.nodes = n.opacityMask.nodes.map(reid);
    }
    return n;
  };
  return reid(copy);
}

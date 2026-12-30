import type { VectorDocument, VectorNode } from './model';

export function releaseOpacityMask(doc: VectorDocument, ids: string[]): VectorDocument {
  const release = (node: VectorNode): VectorNode[] => {
    if (node.kind === 'group' && node.opacityMask && ids.includes(node.id)) {
      return [...node.children, ...node.opacityMask.nodes];
    }
    if (node.kind === 'group') return [{ ...node, children: node.children.flatMap(release) }];
    return [node];
  };
  return { ...doc, nodes: doc.nodes.flatMap(release) };
}

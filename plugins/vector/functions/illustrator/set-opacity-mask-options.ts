import type { VectorDocument, VectorNode } from './model';

export function setOpacityMaskOptions(
  doc: VectorDocument,
  id: string,
  options: Partial<{ clip: boolean; invert: boolean; linked: boolean }>,
): VectorDocument {
  const mapNode = (node: VectorNode): VectorNode => {
    if (node.kind === 'group') {
      return {
        ...node,
        children: node.children.map(mapNode),
        opacityMask:
          node.id === id && node.opacityMask
            ? { ...node.opacityMask, ...options }
            : node.opacityMask,
      };
    }
    return node;
  };
  return { ...doc, nodes: doc.nodes.map(mapNode) };
}

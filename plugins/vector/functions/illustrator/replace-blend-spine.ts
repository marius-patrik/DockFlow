import { nodeSubpaths, type VectorDocument } from './model';

export function replaceBlendSpine(
  doc: VectorDocument,
  blendId: string,
  spineNodeId: string,
): VectorDocument {
  const spineNode = doc.nodes.find((node) => node.id === spineNodeId);
  if (!spineNode) return doc;
  return {
    ...doc,
    nodes: doc.nodes
      .filter((node) => node.id !== spineNodeId)
      .map((node) =>
        node.kind === 'group' && node.blend && node.id === blendId
          ? { ...node, blend: { ...node.blend, spine: nodeSubpaths(spineNode) } }
          : node,
      ),
  };
}

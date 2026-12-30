import type { BlendMode, VectorDocument, VectorNode } from './model';

/** Set object opacity / blend mode / isolation / knockout (Transparency panel). */
export function setTransparency(
  doc: VectorDocument,
  ids: string[],
  patch: Partial<{
    opacity: number;
    blendMode: BlendMode;
    isolateBlending: boolean;
    knockoutGroup: boolean;
    knockout: boolean;
  }>,
): VectorDocument {
  const mapNode = (node: VectorNode): VectorNode => {
    const mapped = node.kind === 'group' ? { ...node, children: node.children.map(mapNode) } : node;
    if (!ids.includes(node.id)) return mapped;
    return {
      ...mapped,
      appearance: {
        ...mapped.appearance,
        ...(patch.opacity !== undefined
          ? { opacity: Math.min(1, Math.max(0, patch.opacity)) }
          : {}),
        ...(patch.blendMode !== undefined ? { blendMode: patch.blendMode } : {}),
        ...(patch.isolateBlending !== undefined ? { isolateBlending: patch.isolateBlending } : {}),
        ...(patch.knockoutGroup !== undefined ? { knockoutGroup: patch.knockoutGroup } : {}),
        ...(patch.knockout !== undefined ? { knockout: patch.knockout } : {}),
      },
    };
  };
  return { ...doc, nodes: doc.nodes.map(mapNode) };
}

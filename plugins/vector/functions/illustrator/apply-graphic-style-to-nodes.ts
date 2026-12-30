import { allGraphicStyles } from './all-graphic-styles';
import { mapVectorNodes } from './appearance-stack-map-vector-nodes';
import { applyGraphicStyle } from './apply-graphic-style';
import type { VectorDocument } from './model';

export function applyGraphicStyleToNodes(
  doc: VectorDocument,
  styleId: string,
  nodeIds: string[],
  mode?: 'replace' | 'add',
): VectorDocument {
  const style = allGraphicStyles(doc).find((entry) => entry.id === styleId);
  if (!style) return doc;
  const effective = mode ?? style.applyScope ?? 'replace';
  const ids = new Set(nodeIds);
  return {
    ...doc,
    nodes: mapVectorNodes(doc.nodes, (node) => {
      if (!ids.has(node.id)) return node;
      const applied = applyGraphicStyle(node, style, effective);
      return {
        ...applied,
        appearance: {
          ...applied.appearance,
          graphicStyleId: effective === 'replace' ? style.id : node.appearance.graphicStyleId,
        },
      };
    }),
  };
}

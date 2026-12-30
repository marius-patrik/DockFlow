import type { VectorDocument, WidthPoint } from '../model';

/** Set/replace width points on a node's stroke items. */
export function setWidthPoints(
  doc: VectorDocument,
  nodeId: string,
  points: WidthPoint[],
): VectorDocument {
  return {
    ...doc,
    nodes: doc.nodes.map((node) =>
      node.id === nodeId
        ? {
            ...node,
            appearance: {
              ...node.appearance,
              items: node.appearance.items.map((item) =>
                item.kind === 'stroke' && item.stroke
                  ? { ...item, stroke: { ...item.stroke, widthPoints: points } }
                  : item,
              ),
            },
          }
        : node,
    ),
  };
}

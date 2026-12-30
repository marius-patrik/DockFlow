import {
  type GradientPaint,
  newId,
  type Paint,
  type VectorDocument,
  type VectorNode,
} from './model';

// --- Document operations ---------------------------------------------------
export function setGradientOnNode(
  doc: VectorDocument,
  nodeId: string,
  itemId: string | null,
  paint: GradientPaint,
): VectorDocument {
  const mapNode = (node: VectorNode): VectorNode => {
    if (node.id !== nodeId) {
      return node.kind === 'group' ? { ...node, children: node.children.map(mapNode) } : node;
    }
    let done = false;
    const items = node.appearance.items.map((item) => {
      if (done) return item;
      if (itemId ? item.id === itemId : item.kind === 'fill') {
        done = true;
        return { ...item, paint: structuredClone(paint) as Paint };
      }
      return item;
    });
    if (!done)
      items.unshift({
        id: newId('fill'),
        kind: 'fill',
        paint: structuredClone(paint) as Paint,
        opacity: 1,
        blendMode: 'normal',
        visible: true,
      });
    return { ...node, appearance: { ...node.appearance, items } };
  };
  return { ...doc, nodes: doc.nodes.map(mapNode) };
}

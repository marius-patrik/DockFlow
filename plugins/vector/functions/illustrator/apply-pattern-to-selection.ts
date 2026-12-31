import { newId, type PatternPaint, type VectorDocument, type VectorNode } from './model';

export function applyPatternToSelection(
  doc: VectorDocument,
  nodeIds: string[],
  paint: PatternPaint,
  target: 'fill' | 'stroke' = 'fill',
): VectorDocument {
  const mapNode = (node: VectorNode): VectorNode => {
    if (!nodeIds.includes(node.id)) {
      return node.kind === 'group' ? { ...node, children: node.children.map(mapNode) } : node;
    }
    const items = [...node.appearance.items];
    const index = items.findIndex((i) => i.kind === target);
    const existingItem = items[index];
    if (index >= 0 && existingItem)
      items[index] = { ...existingItem, paint: structuredClone(paint) };
    else
      items.unshift({
        id: newId(target),
        kind: target,
        paint: structuredClone(paint),
        opacity: 1,
        blendMode: 'normal',
        visible: true,
      } as (typeof items)[number]);
    return { ...node, appearance: { ...node.appearance, items } };
  };
  return { ...doc, nodes: doc.nodes.map(mapNode) };
}

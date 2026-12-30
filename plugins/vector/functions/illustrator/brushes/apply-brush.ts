import { solidPaint, strokeItem, type VectorDocument, type VectorNode } from '../model';

/** Apply (or remove, brushId null) a brush on selected nodes' strokes. */
export function applyBrush(
  doc: VectorDocument,
  ids: string[],
  brushId: string | null,
): VectorDocument {
  const idSet = new Set(ids);
  const mapNode = (node: VectorNode): VectorNode => {
    if (node.kind === 'group') return { ...node, children: node.children.map(mapNode) };
    if (!idSet.has(node.id)) return node;
    const hasStroke = node.appearance.items.some((i) => i.kind === 'stroke');
    const items = hasStroke
      ? node.appearance.items.map((item) =>
          item.kind === 'stroke' ? { ...item, brushId: brushId ?? undefined } : item,
        )
      : brushId
        ? [{ ...strokeItem(solidPaint('#1c1c1e'), 2), brushId }, ...node.appearance.items]
        : node.appearance.items;
    return { ...node, appearance: { ...node.appearance, items } };
  };
  return { ...doc, nodes: doc.nodes.map(mapNode) };
}

import { nodeBounds, type VectorDocument, type VectorNode } from '../model';
import { paintBaseColor } from '../paint-base-color';
import { mixHex } from './mix-hex';

export function blendNodes(doc: VectorDocument, axis: 'stack' | 'x' | 'y'): VectorDocument {
  const flat: VectorNode[] = [];
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      if (node.kind === 'group') walk(node.children);
      else flat.push(node);
    }
  };
  walk(doc.nodes);
  const fills = flat
    .map((node) => ({
      node,
      color: paintBaseColor(
        node.appearance.items.find((i) => i.kind === 'fill')?.paint ?? { type: 'none' },
        doc.swatches,
      ),
    }))
    .filter((entry): entry is { node: VectorNode; color: string } => Boolean(entry.color));
  if (fills.length < 2) return doc;
  const ordered = [...fills];
  if (axis !== 'stack')
    ordered.sort((a, b) => {
      const ba = nodeBounds(a.node);
      const bb = nodeBounds(b.node);
      return axis === 'x' ? ba.x - bb.x : ba.y - bb.y;
    });
  const first = ordered[0]?.color ?? '#000000';
  const last = ordered[ordered.length - 1]?.color ?? first;
  const recolor = new Map(
    ordered.map((entry, i) => [entry.node.id, mixHex(first, last, i / (ordered.length - 1))]),
  );
  const apply = (nodes: VectorNode[]): VectorNode[] =>
    nodes.map((node) => {
      if (node.kind === 'group') return { ...node, children: apply(node.children) };
      const color = recolor.get(node.id);
      if (!color) return node;
      return {
        ...node,
        appearance: {
          ...node.appearance,
          items: node.appearance.items.map((item) =>
            item.kind === 'fill' && item.paint.type === 'solid'
              ? { ...item, paint: { type: 'solid' as const, color } }
              : item,
          ),
        },
      };
    });
  return { ...doc, nodes: apply(doc.nodes) };
}

import type { Paint, VectorDocument, VectorNode } from './model';
import { transformPaintOnly } from './transform-paint-only';
import type { DialogTransform } from './transform-system';

function mapPaints(node: VectorNode, fn: (paint: Paint) => Paint): VectorNode {
  const mapped: VectorNode = {
    ...node,
    appearance: {
      ...node.appearance,
      items: node.appearance.items.map((item) =>
        item.paint ? { ...item, paint: fn(item.paint) } : item,
      ),
    },
  };
  return mapped.kind === 'group'
    ? { ...mapped, children: mapped.children.map((c) => mapPaints(c, fn)) }
    : mapped;
}

/** Rotate/reflect/scale pattern+gradient only; geometry untouched. */
export function transformFillsOnly(
  doc: VectorDocument,
  ids: string[],
  spec: DialogTransform,
): VectorDocument {
  const set = new Set(ids);
  return {
    ...doc,
    nodes: doc.nodes.map((n) =>
      set.has(n.id) ? mapPaints(n, (paint) => transformPaintOnly(paint, spec)) : n,
    ),
  };
}

import type { VectorDocument, VectorNode } from '../model';
import { expandStrokeItem } from './expand-stroke-item';

/** Expand brush strokes on selected nodes to plain paths (Expand Appearance). */
export function expandBrushStrokes(doc: VectorDocument, ids: string[]): VectorDocument {
  const idSet = new Set(ids);
  const expandNode = (node: VectorNode): VectorNode[] => {
    if (node.kind === 'group') {
      return [{ ...node, children: node.children.flatMap(expandNode) }];
    }
    if (!idSet.has(node.id)) return [node];
    const extra: VectorNode[] = [];
    const items = node.appearance.items.filter((item) => {
      const expanded = expandStrokeItem(doc, node, item);
      if (expanded) {
        extra.push(...expanded);
        return false;
      }
      return true;
    });
    const base: VectorNode[] =
      items.length > 0 ? [{ ...node, appearance: { ...node.appearance, items } }] : [];
    return [...base, ...extra];
  };
  return { ...doc, nodes: doc.nodes.flatMap(expandNode) };
}

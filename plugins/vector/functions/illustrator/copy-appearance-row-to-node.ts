import { mapVectorNodes } from './appearance-stack-map-vector-nodes';
import { syncArrays } from './appearance-stack-sync-arrays';
import { findVectorNode } from './find-vector-node';
import { type Appearance, newId, type VectorDocument } from './model';
import { repairedStackOrder } from './repaired-stack-order';

/** Copy one appearance row (fill/stroke/effect) onto another object. */
export function copyAppearanceRowToNode(
  doc: VectorDocument,
  sourceNodeId: string,
  rowId: string,
  targetNodeId: string,
): VectorDocument {
  const source = findVectorNode(doc.nodes, sourceNodeId);
  if (!source || !findVectorNode(doc.nodes, targetNodeId)) return doc;
  const item = source.appearance.items.find((entry) => entry.id === rowId);
  const effect = (source.appearance.effects ?? []).find((entry) => entry.id === rowId);
  if (!item && !effect) return doc;
  const copyId = newId(item ? item.kind : 'effect');
  return {
    ...doc,
    nodes: mapVectorNodes(doc.nodes, (node) => {
      if (node.id !== targetNodeId) return node;
      const appearance: Appearance = {
        ...node.appearance,
        items: item
          ? [{ ...structuredClone(item), id: copyId }, ...node.appearance.items]
          : node.appearance.items,
        effects: effect
          ? [{ ...structuredClone(effect), id: copyId }, ...(node.appearance.effects ?? [])]
          : node.appearance.effects,
      };
      return {
        ...node,
        appearance: syncArrays(appearance, [copyId, ...repairedStackOrder(node.appearance)]),
      };
    }),
  };
}

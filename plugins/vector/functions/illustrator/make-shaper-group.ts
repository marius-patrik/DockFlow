import { replaceNodes } from './live-paint-replace-nodes';
import { newId, type VectorDocument, type VectorNode } from './model';

/** Wrap recognised shapes in a Shaper group (or add to an existing one). */
export function makeShaperGroup(
  doc: VectorDocument,
  ids: string[],
  scribbleWidth = 24,
): { document: VectorDocument; groupId: string | null } {
  const nodes = doc.nodes.filter((n) => ids.includes(n.id) && !n.locked);
  if (!nodes.length) return { document: doc, groupId: null };
  const group: VectorNode = {
    kind: 'group',
    id: newId('shaper'),
    name: 'Shaper Group',
    children: nodes,
    shaper: { scribbleWidth },
    appearance: { items: [], opacity: 1 },
    visible: true,
    locked: false,
    layerId: nodes[0]?.layerId,
  };
  return { document: replaceNodes(doc, ids, [group]), groupId: group.id };
}

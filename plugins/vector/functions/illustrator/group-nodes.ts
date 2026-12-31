import { newId, type VectorDocument } from './model';
import { cloneDoc } from './structure-clone-doc';

export function groupNodes(doc: VectorDocument, nodeIds: string[]): VectorDocument {
  const members = doc.nodes.filter((n) => nodeIds.includes(n.id));
  if (members.length < 2) return doc;
  const next = cloneDoc(doc);
  next.nodes = next.nodes.filter((n) => !nodeIds.includes(n.id));
  next.nodes.push({
    kind: 'group',
    id: newId('group'),
    name: 'Group',
    children: structuredClone(members),
    appearance: { items: [], opacity: 1 },
    visible: true,
    locked: false,
    layerId: members[0]?.layerId ?? next.activeLayerId,
  });
  return next;
}

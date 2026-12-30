import { newId, type VectorDocument, type VectorNode } from './model';

/** Make clipping mask: topmost selected object clips the rest (Ctrl+7). */
export function makeClippingMask(doc: VectorDocument, ids: string[]): VectorDocument {
  const selected = doc.nodes.filter((n) => ids.includes(n.id));
  if (selected.length < 2) return doc;
  const group: VectorNode = {
    kind: 'group',
    id: newId('clip-group'),
    name: 'Clipping group',
    clip: true,
    children: selected,
    appearance: { items: [], opacity: 1 },
    visible: true,
    locked: false,
  };
  const firstIndex = doc.nodes.findIndex((n) => ids.includes(n.id));
  const nodes = doc.nodes.filter((n) => !ids.includes(n.id));
  nodes.splice(Math.max(0, firstIndex), 0, group);
  return { ...doc, nodes };
}

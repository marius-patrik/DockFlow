import { newId, type VectorDocument, type VectorNode } from './model';

/**
 * Make opacity mask: topmost selected object becomes the mask artwork,
 * the rest are grouped under it (Transparency panel Make Mask).
 */
export function makeOpacityMask(doc: VectorDocument, ids: string[]): VectorDocument {
  const selected = doc.nodes.filter((n) => ids.includes(n.id));
  if (selected.length < 2) return doc;
  const maskNode = selected[selected.length - 1];
  if (!maskNode) return doc;
  const group: VectorNode = {
    kind: 'group',
    id: newId('opacity-mask-group'),
    name: 'Opacity mask group',
    children: selected.slice(0, -1),
    opacityMask: { nodes: [maskNode], clip: true, invert: false, linked: true },
    appearance: { items: [], opacity: 1 },
    visible: true,
    locked: false,
  };
  const firstIndex = doc.nodes.findIndex((n) => ids.includes(n.id));
  const nodes = doc.nodes.filter((n) => !ids.includes(n.id));
  nodes.splice(Math.max(0, firstIndex), 0, group);
  return { ...doc, nodes };
}

import { newId, type VectorDocument, type VectorNode } from '../model';
import type { DrawingMode } from './stylus-types';

/**
 * Insert artwork per drawing mode: Normal on top, Behind at the back
 * (behind the selected object when given), Inside clipped by the
 * selected container object/group.
 */
export function insertWithDrawingMode(
  doc: VectorDocument,
  node: VectorNode,
  mode: DrawingMode,
  containerId?: string | null,
): { document: VectorDocument; nodeId: string } {
  const placed = { ...node, layerId: node.layerId ?? doc.activeLayerId };
  if (mode === 'behind') {
    const at = containerId ? doc.nodes.findIndex((n) => n.id === containerId) : 0;
    const nodes = [...doc.nodes];
    nodes.splice(Math.max(0, at), 0, placed);
    return { document: { ...doc, nodes }, nodeId: placed.id };
  }
  if (mode === 'inside' && containerId) {
    const container = doc.nodes.find((n) => n.id === containerId);
    if (container) {
      const group: VectorNode = {
        kind: 'group',
        id: newId('clip'),
        name: `Draw Inside ${container.name}`,
        clip: true,
        clipAppearanceRetained: true,
        children: [placed, container],
        appearance: { items: [], opacity: 1 },
        visible: true,
        locked: false,
        layerId: container.layerId ?? doc.activeLayerId,
      };
      return {
        document: {
          ...doc,
          nodes: doc.nodes.map((n) => (n.id === containerId ? group : n)),
        },
        nodeId: placed.id,
      };
    }
  }
  return { document: { ...doc, nodes: [...doc.nodes, placed] }, nodeId: placed.id };
}

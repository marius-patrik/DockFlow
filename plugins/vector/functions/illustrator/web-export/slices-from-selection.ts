import { newId, nodeBounds, type SliceDef, type VectorDocument } from '../model';

/** Slices from the current selection bounds (one per object). */
export function slicesFromSelection(doc: VectorDocument, nodeIds: string[]): SliceDef[] {
  return doc.nodes
    .filter((n) => nodeIds.includes(n.id))
    .map((node, i) => {
      const b = nodeBounds(node);
      return {
        id: newId('slice'),
        name: node.name || `Slice ${i + 1}`,
        x: b.x,
        y: b.y,
        width: b.width,
        height: b.height,
        type: 'image' as const,
      };
    });
}

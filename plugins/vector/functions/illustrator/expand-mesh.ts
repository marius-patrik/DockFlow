import { rgbaToHex } from './gradients-rgba-to-hex';
import { newId, nodeBounds, type VectorDocument, type VectorNode } from './model';
import { sampleMesh } from './sample-mesh';

/** Expand a mesh-painted node into filled cell paths (parity §8). */
export function expandMesh(doc: VectorDocument, nodeId: string): VectorDocument {
  const node = doc.nodes.find((n) => n.id === nodeId);
  if (!node) return doc;
  const item = node.appearance.items.find(
    (i) => i.paint.type === 'gradient' && i.paint.gradientType === 'mesh',
  );
  if (!item || item.paint.type !== 'gradient' || !item.paint.mesh) return doc;
  const paint = item.paint;
  const mesh = item.paint.mesh;
  const bounds = nodeBounds(node);
  const { rows, cols } = mesh;
  const cells: VectorNode[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const x = bounds.x + (col / cols) * bounds.width;
      const y = bounds.y + (row / rows) * bounds.height;
      const w = bounds.width / cols;
      const h = bounds.height / rows;
      const sampled = sampleMesh(paint, (col + 0.5) / cols, (row + 0.5) / rows, doc.swatches);
      cells.push({
        kind: 'path',
        id: newId('mesh-cell'),
        name: `Mesh cell ${row + 1},${col + 1}`,
        layerId: node.layerId,
        visible: true,
        locked: false,
        opacity: 1,
        blendMode: 'normal',
        appearance: {
          opacity: 1,
          items: [
            {
              id: newId('fill'),
              kind: 'fill',
              paint: { type: 'solid', color: rgbaToHex(sampled) },
              opacity: sampled.a,
              blendMode: 'normal',
              visible: true,
            },
          ],
        },
        subpaths: [
          {
            closed: true,
            anchors: [
              { point: { x, y } },
              { point: { x: x + w, y } },
              { point: { x: x + w, y: y + h } },
              { point: { x, y: y + h } },
            ],
          },
        ],
      } as VectorNode);
    }
  }
  return { ...doc, nodes: doc.nodes.flatMap((n) => (n.id === nodeId ? cells : [n])) };
}

import type { Paint, Vec, VectorDocument } from './model';
import { nodeFaceRings } from './node-face-rings';
import { pointInRing } from './point-in-ring';
import { proxyPaint } from './proxy-paint';

/** Alt-pick: fill paint of the topmost artwork under a point. */
export function pickPaintAt(doc: VectorDocument, point: Vec): Paint | null {
  for (let i = doc.nodes.length - 1; i >= 0; i--) {
    const node = doc.nodes[i];
    if (node === undefined) continue;
    if (!node.visible) continue;
    const rings = nodeFaceRings(node);
    if (
      rings.some((ring) =>
        pointInRing(
          point,
          ring.map(([x, y]) => ({ x, y })),
        ),
      )
    ) {
      const fill = proxyPaint(node.appearance, 'fill');
      return fill.type === 'none' ? null : structuredClone(fill);
    }
  }
  return null;
}

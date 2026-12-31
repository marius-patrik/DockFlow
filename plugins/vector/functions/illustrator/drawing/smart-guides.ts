import { nodeBounds, nodeSubpaths, type Vec, type VectorDocument } from '../model';
import { dist } from './dist';
import type { SmartGuide } from './stylus-types';

/** Smart Guides while drawing: alignment/anchor/intersection hints. */
export function smartGuides(doc: VectorDocument, point: Vec, tolerance = 6): SmartGuide[] {
  const guides: SmartGuide[] = [];
  for (const node of doc.nodes) {
    if (!node.visible) continue;
    const b = nodeBounds(node);
    const xs: [number, SmartGuide['kind']][] = [
      [b.x, 'edge'],
      [b.x + b.width / 2, 'centre'],
      [b.x + b.width, 'edge'],
    ];
    const ys: [number, SmartGuide['kind']][] = [
      [b.y, 'edge'],
      [b.y + b.height / 2, 'centre'],
      [b.y + b.height, 'edge'],
    ];
    for (const [x, kind] of xs)
      if (Math.abs(x - point.x) <= tolerance)
        guides.push({ orientation: 'vertical', position: x, kind, label: `${node.name} ${kind}` });
    for (const [y, kind] of ys)
      if (Math.abs(y - point.y) <= tolerance)
        guides.push({
          orientation: 'horizontal',
          position: y,
          kind,
          label: `${node.name} ${kind}`,
        });
    for (const sp of nodeSubpaths(node))
      for (const a of sp.anchors)
        if (dist(point, a.point) <= tolerance)
          guides.push({
            orientation: 'vertical',
            position: a.point.x,
            kind: 'anchor',
            label: `${node.name} anchor`,
          });
  }
  return guides.slice(0, 12);
}

import type { VectorDocument, VectorNode } from './model';
import { usedColors } from './used-colors';

export function deleteUnusedSwatches(doc: VectorDocument): VectorDocument {
  const used = new Set(usedColors(doc));
  const referenced = new Set<string>();
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      if (node.kind === 'group') {
        walk(node.children);
        if (node.opacityMask) walk(node.opacityMask.nodes);
      }
      for (const item of node.appearance.items) {
        if (item.paint.type === 'solid' && item.paint.swatchId) referenced.add(item.paint.swatchId);
        if (item.paint.type === 'gradient') {
          item.paint.stops.forEach((stop) => {
            if (stop.swatchId) referenced.add(stop.swatchId);
          });
        }
      }
    }
  };
  walk(doc.nodes);
  for (const symbol of doc.symbols) walk(symbol.nodes);
  return {
    ...doc,
    swatches: doc.swatches.filter((s) => referenced.has(s.id) || used.has(s.color.toLowerCase())),
  };
}

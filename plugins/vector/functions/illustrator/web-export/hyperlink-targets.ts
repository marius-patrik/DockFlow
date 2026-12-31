import { nodeBounds, type VectorDocument, type VectorNode } from '../model';
import type { HyperlinkTarget } from './colour-table-types';

/**
 * Every hyperlink in the document with its bounds: objects (Attributes
 * panel) + slices with URLs. One source for SVG <a>, image maps and
 * PDF link annotations, so all three exports agree.
 */
export function hyperlinkTargets(doc: VectorDocument): HyperlinkTarget[] {
  const targets: HyperlinkTarget[] = [];
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      if (node.hyperlink?.trim() && node.visible) {
        const b = nodeBounds(node);
        targets.push({
          kind: 'object',
          id: node.id,
          name: node.name,
          url: node.hyperlink.trim(),
          altText: node.altText ?? node.name,
          x: b.x,
          y: b.y,
          width: b.width,
          height: b.height,
        });
      }
      if (node.kind === 'group') walk(node.children);
    }
  };
  walk(doc.nodes);
  for (const slice of doc.slices) {
    if (!slice.url?.trim()) continue;
    targets.push({
      kind: 'slice',
      id: slice.id,
      name: slice.name,
      url: slice.url.trim(),
      altText: slice.altText ?? slice.name,
      x: slice.x,
      y: slice.y,
      width: slice.width,
      height: slice.height,
    });
  }
  return targets;
}

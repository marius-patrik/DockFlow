import type { VectorDocument, VectorNode } from '../model';
import type { AccessibilityNode } from './web-export-types';

/** Canvas object tree for the accessibility tree, mirroring layer order. */
export function accessibilityTree(doc: VectorDocument): AccessibilityNode[] {
  const out: AccessibilityNode[] = doc.artboards.map((board) => ({
    id: board.id,
    role: 'figure',
    label: board.altText || board.name,
    decorative: false,
    depth: 0,
  }));
  const walk = (nodes: VectorNode[], depth: number) => {
    for (const node of nodes) {
      out.push({
        id: node.id,
        role:
          node.kind === 'text'
            ? 'text'
            : node.kind === 'image'
              ? 'img'
              : node.kind === 'group'
                ? 'group'
                : 'graphics-symbol',
        label: node.decorative ? '' : node.altText || node.name,
        decorative: node.decorative ?? false,
        hyperlink: node.hyperlink,
        depth,
      });
      if (node.kind === 'group') walk(node.children, depth + 1);
    }
  };
  walk(doc.nodes, 1);
  return out;
}

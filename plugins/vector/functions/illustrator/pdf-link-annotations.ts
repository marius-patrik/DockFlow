import { nodeBounds, type VectorDocument, type VectorNode } from './model';
import type { PdfLinkAnnotation } from './web-depth';

/** Hyperlinks on objects/text and slices become PDF /Link annotations,
 * flipped into PDF page space for the given artboard/page height. */
export function pdfLinkAnnotations(doc: VectorDocument, pageHeight?: number): PdfLinkAnnotation[] {
  const board = doc.artboards[0] ?? { x: 0, y: 0, width: 800, height: 600 };
  const height = pageHeight ?? board.height;
  const flip = (
    x: number,
    y: number,
    width: number,
    h: number,
  ): [number, number, number, number] => [
    Math.round((x - board.x) * 100) / 100,
    Math.round((height - (y - board.y) - h) * 100) / 100,
    Math.round((x - board.x + width) * 100) / 100,
    Math.round((height - (y - board.y)) * 100) / 100,
  ];
  const annotations: PdfLinkAnnotation[] = [];
  const walk = (nodes: VectorNode[]) => {
    for (const node of nodes) {
      if (node.hyperlink) {
        const b = nodeBounds(node);
        annotations.push({
          url: node.hyperlink,
          rect: flip(b.x, b.y, b.width, b.height),
          source: 'object',
          name: node.name,
        });
      }
      if (node.kind === 'group') walk(node.children);
    }
  };
  walk(doc.nodes);
  for (const slice of doc.slices) {
    if (slice.url) {
      annotations.push({
        url: slice.url,
        rect: flip(slice.x, slice.y, slice.width, slice.height),
        source: 'slice',
        name: slice.name,
      });
    }
  }
  return annotations;
}

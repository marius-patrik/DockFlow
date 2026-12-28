import { PDFArray, type PDFDocument, PDFName, PDFString } from 'pdf-lib';
import type { VectorDocument } from './model';
import { hyperlinkTargetsForBoard } from './web-export';

/**
 * PDF link annotations (slice 36, §22): hyperlink objects + slices
 * become clickable /Annots on the page, clipped to the page source
 * box, with alt text as /Contents. Same target list as SVG <a> and
 * image maps (hyperlinkTargets), so exports agree.
 */
export function addPdfLinkAnnotations(
  pdf: PDFDocument,
  page: ReturnType<PDFDocument['addPage']>,
  doc: VectorDocument,
  source: { x: number; y: number; width: number; height: number },
  px: (x: number) => number,
  py: (y: number) => number,
  scale = 1,
): number {
  const targets = hyperlinkTargetsForBoard(doc, source);
  if (targets.length === 0) return 0;
  const annots = targets.map((target) => {
    const x1 = px(target.x);
    const x2 = px(target.x + target.width);
    const yTop = py(target.y);
    const yBottom = py(target.y + target.height);
    const dict = pdf.context.obj({
      Type: 'Annot',
      Subtype: 'Link',
      Rect: [Math.min(x1, x2), Math.min(yTop, yBottom), Math.max(x1, x2), Math.max(yTop, yBottom)],
      Border: [0, 0, 0],
      F: 4,
      Contents: PDFString.of(target.altText || target.name),
      A: pdf.context.obj({ Type: 'Action', S: 'URI', URI: PDFString.of(target.url) }),
    });
    void scale;
    return pdf.context.register(dict);
  });
  const existing = page.node.get(PDFName.of('Annots'));
  const prior = existing instanceof PDFArray ? existing.asArray() : [];
  page.node.set(PDFName.of('Annots'), pdf.context.obj([...prior, ...annots]));
  return annots.length;
}

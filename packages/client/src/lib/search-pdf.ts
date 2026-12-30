import type { PDFDocumentProxy } from 'pdfjs-dist';
import { type PdfSearchMatch, type TextItemLike } from '@dockflow/plugin-document/functions/pdf-engine';

/**
 * Find all (case-insensitive) occurrences of `query`. Extracts text page
 * by page (yielding between pages so the UI stays responsive) and maps
 * each hit back to a page-fraction rect via the item transform.
 * Rect x-offset inside a text item is approximated proportionally by
 * character position — accurate enough for highlighting.
 */
export async function searchPdf(
  doc: PDFDocumentProxy,
  query: string,
  rotation: number,
  isCancelled: () => boolean,
  onProgress?: (pagesDone: number, totalPages: number) => void,
): Promise<PdfSearchMatch[]> {
  const needle = query.toLowerCase();
  const matches: PdfSearchMatch[] = [];
  if (!needle) return matches;
  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
    if (isCancelled()) return matches;
    const page = await doc.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1, rotation: (page.rotate + rotation) % 360 });
    const content = await page.getTextContent();
    const items = content.items.filter(
      (item): item is typeof item & TextItemLike => 'str' in item,
    ) as TextItemLike[];

    // Join items with a space so phrases spanning items still match;
    // remember where each item starts in the joined string.
    let joined = '';
    const starts: number[] = [];
    for (const item of items) {
      starts.push(joined.length);
      joined += item.str;
      joined += item.hasEOL ? '\n' : ' ';
    }
    const haystack = joined.toLowerCase();
    let from = 0;
    for (;;) {
      const at = haystack.indexOf(needle, from);
      if (at === -1) break;
      from = at + Math.max(1, needle.length);
      // Item containing the match start.
      let itemIndex = starts.length - 1;
      while (itemIndex > 0 && (starts[itemIndex] ?? 0) > at) itemIndex -= 1;
      const item = items[itemIndex];
      if (!item) continue;
      const charOffset = Math.max(0, at - (starts[itemIndex] ?? 0));
      const frac = item.str.length > 0 ? Math.min(1, charOffset / item.str.length) : 0;
      const matchFrac = item.str.length > 0 ? Math.min(1, needle.length / item.str.length) : 1;
      // Item transform: [a b c d e f], origin bottom-left in PDF space.
      // width/height are in text space; scale x by the horizontal axis.
      const xPdf = (item!.transform[4] ?? 0) + frac * item.width;
      const yPdf = item.transform[5] ?? 0;
      const wPdf = Math.max(2, matchFrac * item.width);
      const hPdf = Math.max(2, item.height || Math.abs(item.transform[3] ?? 0) || 10);
      const [vx1, vy1] = viewport.convertToViewportPoint(xPdf, yPdf);
      const [vx2, vy2] = viewport.convertToViewportPoint(xPdf + wPdf, yPdf + hPdf);
      matches.push({
        page: pageNumber,
        rotation,
        rect: {
          x: Math.min(vx1, vx2) / viewport.width,
          y: Math.min(vy1, vy2) / viewport.height,
          w: Math.abs(vx2 - vx1) / viewport.width,
          h: Math.abs(vy2 - vy1) / viewport.height,
        },
        snippet: joined
          .slice(Math.max(0, at - 30), at + needle.length + 30)
          .replace(/\s+/g, ' ')
          .trim(),
      });
      if (matches.length >= 2000) return matches;
    }
    onProgress?.(pageNumber, doc.numPages);
    // Yield so a huge document does not freeze the panel.
    if (pageNumber % 8 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return matches;
}

import type { ExtractedPdfPage } from '@dockflow/client/lib/document-types';
import { getDocument, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { TextItemLike } from './pdf-text-extraction';
import { pdfjsAssetUrl } from './pdf-text-extraction-pdfjs-asset-url';

function standardFontDataUrl(): string {
  return pdfjsAssetUrl('standard_fonts');
}

function cMapUrl(): string {
  return pdfjsAssetUrl('cmaps');
}

async function extractPages(doc: PDFDocumentProxy): Promise<ExtractedPdfPage[]> {
  const pages: ExtractedPdfPage[] = [];
  for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber += 1) {
    const page = await doc.getPage(pageNumber);
    const content = await page.getTextContent();
    const items = content.items.filter(
      (item): item is typeof item & TextItemLike => 'str' in item,
    ) as TextItemLike[];
    const lines: string[] = [];
    let current = '';
    let lastY: number | null = null;
    let lastHeight = 0;
    for (const item of items) {
      const y = item.transform[5]!;
      const height = item.height || Math.abs(item.transform[3] ?? 0) || 10;
      if (lastY !== null && Math.abs(y - lastY) > Math.max(2, height * 0.5)) {
        if (current.trim()) lines.push(current.trim());
        // Paragraph gap: blank line marker.
        if (Math.abs(y - lastY) > Math.max(lastHeight, height) * 1.8) lines.push('');
        current = '';
      }
      if (current && !current.endsWith(' ') && !item.str.startsWith(' ')) current += ' ';
      current += item.str;
      lastY = y ?? null;
      lastHeight = height;
      if (item.hasEOL) {
        if (current.trim()) lines.push(current.trim());
        current = '';
        lastY = null;
      }
    }
    if (current.trim()) lines.push(current.trim());
    pages.push({ page: pageNumber, lines, text: lines.join('\n') });
  }
  return pages;
}

/**
 * Extract text page by page. Line breaks come from pdf.js `hasEOL` and
 * large y jumps; paragraph breaks from larger vertical gaps. This is a
 * reading-order approximation — columns/tables interleave — which is
 * why the Document panel presents it as an editable draft, not a
 * faithful conversion.
 */
export async function extractPdfText(bytes: Uint8Array): Promise<ExtractedPdfPage[]> {
  const task = getDocument({
    data: bytes.slice(),
    standardFontDataUrl: standardFontDataUrl(),
    cMapUrl: cMapUrl(),
    cMapPacked: true,
  });
  const doc = await task.promise;
  try {
    return await extractPages(doc);
  } finally {
    await task.destroy();
  }
}

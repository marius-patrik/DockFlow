import type { ExtractedPdfPage } from '@dockflow/client/lib/document-types';
import { getDocument, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';

export type { ExtractedPdfPage };

/**
 * Server-side PDF text extraction (pdf.js legacy build under Bun),
 * behind `document.pdf.extractText`
 * (.agents/notes/requirements/server-processing-phase-1.md). Page rendering and search
 * highlighting stay client-side in packages/client/src/lib/pdf-engine.ts.
 */

interface TextItemLike {
  str: string;
  transform: number[];
  width: number;
  height: number;
  hasEOL?: boolean;
}

/** Installed pdfjs-dist asset dirs, resolved from this module. */
function pdfjsAssetUrl(dir: string): string {
  // pdf.js under Bun/Node reads these as filesystem paths.
  return new URL(`../../../node_modules/pdfjs-dist/${dir}/`, import.meta.url).pathname;
}
function standardFontDataUrl(): string {
  return pdfjsAssetUrl('standard_fonts');
}
function cMapUrl(): string {
  return pdfjsAssetUrl('cmaps');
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
 * Heuristic flow of extracted PDF text into a Tiptap JSON document:
 * short lines in a larger-than-body font are not detectable here (no
 * font sizes in the line model), so headings are guessed from shape —
 * short, no terminal punctuation, followed by body text. Everything
 * else becomes paragraphs; hyphenated line breaks are rejoined.
 */
export function extractedTextToTiptap(pages: ExtractedPdfPage[]): unknown {
  const blocks: unknown[] = [];
  const paragraph = (text: string) => ({
    type: 'paragraph',
    content: [{ type: 'text', text }],
  });
  for (const page of pages) {
    let buffer = '';
    const flush = () => {
      if (buffer.trim()) blocks.push(paragraph(buffer.trim()));
      buffer = '';
    };
    for (const line of page.lines) {
      if (!line) {
        flush();
        continue;
      }
      const isHeading =
        line.length <= 80 &&
        !/[.!?:;,]$/.test(line) &&
        line.split(/\s+/).length <= 10 &&
        buffer === '';
      if (isHeading && blocks.length > 0) {
        blocks.push({
          type: 'heading',
          attrs: { level: 2 },
          content: [{ type: 'text', text: line }],
        });
        continue;
      }
      if (buffer.endsWith('-')) buffer = buffer.slice(0, -1) + line;
      else buffer = buffer ? `${buffer} ${line}` : line;
      if (/[.!?]$/.test(line) && buffer.length > 200) flush();
    }
    flush();
  }
  if (blocks.length === 0) blocks.push({ type: 'paragraph' });
  return { type: 'doc', content: blocks };
}

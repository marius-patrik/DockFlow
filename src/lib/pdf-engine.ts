import {
  GlobalWorkerOptions,
  getDocument,
  type PDFDocumentProxy,
  type PDFPageProxy,
  TextLayer,
} from 'pdfjs-dist';
import type { PdfRect } from '@/lib/pdf';

/**
 * pdf.js engine setup + document helpers for the PDF panel.
 * Imported only by the lazy PdfPanel chunk.
 *
 * Worker: same `new Worker(new URL(..., import.meta.url), {type:'module'})`
 * pattern as Monaco (src/lib/monaco.ts) — Rsbuild/Rspack bundles the worker
 * entry and rewrites the URL. `workerPort` (a live Worker) is used instead
 * of `workerSrc` so no separate asset-URL plumbing is needed.
 */
let workerStarted = false;
function ensureWorker(): void {
  if (workerStarted) return;
  workerStarted = true;
  GlobalWorkerOptions.workerPort = new Worker(
    new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url),
    { type: 'module' },
  );
}

export type { PDFDocumentProxy, PDFPageProxy };
export { TextLayer };

export interface LoadedPdf {
  doc: PDFDocumentProxy;
  destroy: () => Promise<void>;
}

export async function loadPdfDocument(
  data: Uint8Array,
  onPassword?: (updatePassword: (password: string) => void, reason: number) => void,
): Promise<LoadedPdf> {
  ensureWorker();
  // pdf.js transfers (detaches) the buffer; hand it a copy so the panel
  // keeps the original bytes for download/print.
  const task = getDocument({ data: data.slice() });
  if (onPassword) {
    task.onPassword = (updatePassword: (password: string) => void, reason: number) =>
      onPassword(updatePassword, reason);
  }
  const doc = await task.promise;
  return { doc, destroy: () => task.destroy() };
}

/** Page box at scale 1 for a rotation, in CSS pixels (PDF points). */
export async function pageSize(
  doc: PDFDocumentProxy,
  pageNumber: number,
  rotation: number,
): Promise<{ width: number; height: number }> {
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 1, rotation: (page.rotate + rotation) % 360 });
  return { width: viewport.width, height: viewport.height };
}

export interface PdfOutlineItem {
  title: string;
  /** 1-based page, resolved lazily; null when unresolvable/external. */
  page: number | null;
  url: string | null;
  items: PdfOutlineItem[];
}

type RawOutline = Awaited<ReturnType<PDFDocumentProxy['getOutline']>>[number];

async function resolveDestPage(
  doc: PDFDocumentProxy,
  dest: RawOutline['dest'],
): Promise<number | null> {
  try {
    const explicit = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
    if (!explicit || explicit.length === 0) return null;
    const ref = explicit[0] as { num?: number; gen?: number } | number;
    if (typeof ref === 'number') return ref + 1;
    if (ref && typeof ref.num === 'number') {
      return (await doc.getPageIndex(ref as Parameters<PDFDocumentProxy['getPageIndex']>[0])) + 1;
    }
    return null;
  } catch {
    return null;
  }
}

export async function loadOutline(doc: PDFDocumentProxy): Promise<PdfOutlineItem[]> {
  let raw: RawOutline[];
  try {
    raw = (await doc.getOutline()) ?? [];
  } catch {
    return [];
  }
  const convert = async (items: RawOutline[]): Promise<PdfOutlineItem[]> =>
    Promise.all(
      items.map(async (item) => ({
        title: item.title,
        page: await resolveDestPage(doc, item.dest),
        url: item.url ?? null,
        items: await convert((item.items ?? []) as RawOutline[]),
      })),
    );
  return convert(raw);
}

// ---------------------------------------------------------------------------
// Search
// ---------------------------------------------------------------------------

export interface PdfSearchMatch {
  page: number;
  /** Page-fraction rect at the rotation the search ran with. */
  rect: PdfRect;
  rotation: number;
  /** Short context snippet around the match. */
  snippet: string;
}

interface TextItemLike {
  str: string;
  transform: number[];
  width: number;
  height: number;
  hasEOL?: boolean;
}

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
      while (itemIndex > 0 && starts[itemIndex] > at) itemIndex -= 1;
      const item = items[itemIndex];
      if (!item) continue;
      const charOffset = Math.max(0, at - starts[itemIndex]);
      const frac = item.str.length > 0 ? Math.min(1, charOffset / item.str.length) : 0;
      const matchFrac = item.str.length > 0 ? Math.min(1, needle.length / item.str.length) : 1;
      // Item transform: [a b c d e f], origin bottom-left in PDF space.
      // width/height are in text space; scale x by the horizontal axis.
      const xPdf = item.transform[4] + frac * item.width;
      const yPdf = item.transform[5];
      const wPdf = Math.max(2, matchFrac * item.width);
      const hPdf = Math.max(2, item.height || Math.abs(item.transform[3]) || 10);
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

// ---------------------------------------------------------------------------
// Text extraction (flow into the WYSIWYG editor)
// ---------------------------------------------------------------------------

export interface ExtractedPdfPage {
  page: number;
  /** Lines reconstructed from text items (hasEOL + y-position breaks). */
  lines: string[];
  text: string;
}

/**
 * Extract text page by page. Line breaks come from pdf.js `hasEOL` and
 * large y jumps; paragraph breaks from larger vertical gaps. This is a
 * reading-order approximation — columns/tables interleave — which is
 * why the Document panel presents it as an editable draft, not a
 * faithful conversion.
 */
export async function extractPdfText(
  doc: PDFDocumentProxy,
  onProgress?: (pagesDone: number, totalPages: number) => void,
): Promise<ExtractedPdfPage[]> {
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
      const y = item.transform[5];
      const height = item.height || Math.abs(item.transform[3]) || 10;
      if (lastY !== null && Math.abs(y - lastY) > Math.max(2, height * 0.5)) {
        if (current.trim()) lines.push(current.trim());
        // Paragraph gap: blank line marker.
        if (Math.abs(y - lastY) > Math.max(lastHeight, height) * 1.8) lines.push('');
        current = '';
      }
      if (current && !current.endsWith(' ') && !item.str.startsWith(' ')) current += ' ';
      current += item.str;
      lastY = y;
      lastHeight = height;
      if (item.hasEOL) {
        if (current.trim()) lines.push(current.trim());
        current = '';
        lastY = null;
      }
    }
    if (current.trim()) lines.push(current.trim());
    pages.push({ page: pageNumber, lines, text: lines.join('\n') });
    onProgress?.(pageNumber, doc.numPages);
    if (pageNumber % 8 === 0) await new Promise((resolve) => setTimeout(resolve, 0));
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

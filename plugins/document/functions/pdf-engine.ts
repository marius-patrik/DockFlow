import type { PdfRect } from '@dockflow/plugin-document/functions/pdf';
import { type PDFDocumentProxy, TextLayer } from 'pdfjs-dist';

export type { PDFDocumentProxy };
export { TextLayer };

export interface LoadedPdf {
  doc: PDFDocumentProxy;
  destroy: () => Promise<void>;
}

export interface PdfOutlineItem {
  title: string;
  /** 1-based page, resolved lazily; null when unresolvable/external. */
  page: number | null;
  url: string | null;
  items: PdfOutlineItem[];
}

export type RawOutline = Awaited<ReturnType<PDFDocumentProxy['getOutline']>>[number];

export interface PdfSearchMatch {
  page: number;
  /** Page-fraction rect at the rotation the search ran with. */
  rect: PdfRect;
  rotation: number;
  /** Short context snippet around the match. */
  snippet: string;
}

export interface TextItemLike {
  str: string;
  transform: number[];
  width: number;
  height: number;
  hasEOL?: boolean;
}

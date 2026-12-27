/**
 * Shared Document contract types (client + server). Pure types and
 * constants with no imports, so the server can use them without pulling
 * browser code in. Contract: docs/plans/server-processing-phase-1.md.
 */

export interface PageSetup {
  /** Typst paper name: a4, us-letter, a5, … */
  paper: 'a4' | 'us-letter' | 'a5' | 'a3';
  marginCm: number;
  fontFamily: string;
  fontSizePt: number;
  header: string;
  footer: string;
  pageNumbers: boolean;
}

export const DEFAULT_PAGE_SETUP: PageSetup = {
  paper: 'a4',
  marginCm: 2.5,
  fontFamily: 'DejaVu Serif',
  fontSizePt: 11,
  header: '',
  footer: '',
  pageNumbers: true,
};

/** Tiptap JSON node (the WYSIWYG editor's document model). */
export interface TiptapNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: TiptapNode[];
  text?: string | undefined;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
}

export interface PdfFormField {
  name: string;
  type: 'text' | 'checkbox' | 'radio' | 'dropdown' | 'option-list' | 'other';
  value: string;
  options?: string[] | undefined;
  readOnly: boolean;
}

export interface RedactRect {
  /** 1-based page. */
  page: number;
  /** Page-relative fractions (0..1), origin top-left as displayed. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ExtractedPdfPage {
  page: number;
  /** Lines reconstructed from text items (hasEOL + y-position breaks). */
  lines: string[];
  text: string;
}

/**
 * Shared Document contract types (client + server, in @dockflow/lib). Pure types and
 * constants with no imports, so the server can use them without pulling
 * browser code in. Contract: .agents/notes/requirements/server-processing-phase-1.md.
 */

/** Three-zone header/footer text; field tokens: {page} {pages} {title} {author} {chapter} {date} {time}. */
export interface HeaderFooterZones {
  left: string;
  center: string;
  right: string;
}

export interface HeaderFooterVariant {
  header: HeaderFooterZones;
  footer: HeaderFooterZones;
}

export type PageNumberFormat =
  'decimal' | 'roman-lower' | 'roman-upper' | 'letter-lower' | 'letter-upper';

export interface PageNumberSettings {
  enabled: boolean;
  position: 'top' | 'bottom' | 'margin-left' | 'margin-right';
  alignment: 'left' | 'center' | 'right';
  format: PageNumberFormat;
  /** First page number; null continues from the previous section. */
  startAt: number | null;
  /** Prefix the chapter (heading 1) number, e.g. 2-3. */
  chapter: boolean;
  chapterSeparator: '-' | '.' | ':' | '–';
}

/**
 * Insert > Header & Footer model (.agents/notes/requirements/document-header-footer.md).
 * `header`/`footer`/`pageNumbers` on PageSetup stay as the synced
 * legacy summary (centre zones + enablement).
 */
export interface HeaderFooterConfig {
  header: HeaderFooterZones;
  footer: HeaderFooterZones;
  differentFirstPage: boolean;
  firstPage: HeaderFooterVariant;
  differentOddEven: boolean;
  evenPage: HeaderFooterVariant;
  /** Section inherits the previous section's header/footer (§12). */
  linkToPrevious: boolean;
  pageNumber: PageNumberSettings;
}

/** Layout > Columns (.agents/notes/requirements/document-layout.md). */
export interface ColumnSettings {
  count: number;
  spacingCm: number;
  equalWidth: boolean;
  /** Per-column widths when not equal; resolved against text width. */
  widthsCm: number[];
  lineBetween: boolean;
}

/** Layout > Line Numbers. */
export interface LineNumberSettings {
  mode: 'none' | 'continuous' | 'restart-page' | 'restart-section';
  startAt: number;
  countBy: number;
  distanceCm: number;
}

/** Layout > Hyphenation. */
export interface HyphenationSettings {
  mode: 'none' | 'automatic' | 'manual';
  zoneCm: number;
  /** 0 = no limit. */
  limitConsecutive: number;
  hyphenateCaps: boolean;
}

/** Word Design tab model (.agents/notes/requirements/document-design.md). */
export interface ThemeColours {
  text: string;
  background: string;
  accent1: string;
  accent2: string;
  accent3: string;
  accent4: string;
  accent5: string;
  accent6: string;
  hyperlink: string;
  followedHyperlink: string;
}

export type ThemeEffects = 'none' | 'subtle' | 'moderate' | 'intense';

export interface DocumentWatermark {
  kind: 'none' | 'text' | 'picture';
  text: string;
  fontFamily: string;
  sizePt: number;
  colour: string;
  opacity: number;
  layout: 'diagonal' | 'horizontal';
  /** data:image/… URL for picture watermarks (capped on normalise). */
  picture: string;
  /** Picture width as a fraction of page width, 0.1–1. */
  scale: number;
  washout: boolean;
}

export interface DocumentPageBackground {
  kind: 'none' | 'fill' | 'gradient' | 'texture' | 'pattern' | 'picture';
  colour: string;
  colour2: string;
  angle: number;
  pattern: string;
  picture: string;
}

export interface DocumentPageBorder {
  style: 'none' | 'solid' | 'double' | 'dashed' | 'dotted' | 'art';
  colour: string;
  widthPt: number;
  art: 'stars' | 'diamonds' | 'leaves' | 'hearts' | 'waves' | 'checks';
  /** Distance from page edge, pt. */
  offsetPt: number;
  applyTo: 'all' | 'first' | 'section';
}

export interface DocumentDesign {
  themeId: string;
  themeName: string;
  colours: ThemeColours;
  fonts: { heading: string; body: string };
  effects: ThemeEffects;
  styleSet: string;
  spacing: string;
  defaults: {
    fontFamily: string;
    fontSizePt: number;
    spaceAfterPt: number;
    lineSpacing: number;
  };
  watermark: DocumentWatermark;
  pageBackground: DocumentPageBackground;
  pageBorder: DocumentPageBorder;
  /** Show page background / watermark / border in print + export. */
  printBackground: boolean;
}

export interface PageSetup {
  /** Typst paper name: a4, us-letter, a5, … */
  paper: 'a4' | 'us-letter' | 'a5' | 'a3';
  marginCm: number;
  fontFamily: string;
  fontSizePt: number;
  header: string;
  footer: string;
  pageNumbers: boolean;
  headerFooter?: HeaderFooterConfig | undefined;
  /** Layout tab fields; absent = Word defaults (portrait, 1 column…). */
  orientation?: 'portrait' | 'landscape' | undefined;
  customPaperCm?: { widthCm: number; heightCm: number } | null | undefined;
  gutterCm?: number | undefined;
  gutterPosition?: 'left' | 'top' | undefined;
  columns?: ColumnSettings | undefined;
  lineNumbers?: LineNumberSettings | undefined;
  hyphenation?: HyphenationSettings | undefined;
  verticalAlign?: 'top' | 'center' | 'justified' | 'bottom' | undefined;
  headerDistanceCm?: number | undefined;
  footerDistanceCm?: number | undefined;
  design?: DocumentDesign | undefined;
}

/** How a section starts (.agents/notes/requirements/document-sections.md, §12). */
export type SectionStartType = 'next-page' | 'continuous' | 'even-page' | 'odd-page';

/**
 * Per-section property overrides over the document PageSetup. Stored
 * on the section break that ends the section (Word sectPr semantics);
 * the final section uses the document PageSetup itself.
 */
export interface SectionProperties {
  paper?: PageSetup['paper'] | undefined;
  orientation?: 'portrait' | 'landscape' | undefined;
  customPaperCm?: { widthCm: number; heightCm: number } | null | undefined;
  marginCm?: number | undefined;
  gutterCm?: number | undefined;
  gutterPosition?: 'left' | 'top' | undefined;
  columns?: ColumnSettings | undefined;
  lineNumbers?: LineNumberSettings | undefined;
  verticalAlign?: PageSetup['verticalAlign'];
  headerDistanceCm?: number | undefined;
  footerDistanceCm?: number | undefined;
  headerFooter?: HeaderFooterConfig | undefined;
  footnotePlacement?: 'page' | 'section-end' | 'document-end' | undefined;
  endnotePlacement?: 'section-end' | 'document-end' | undefined;
}

/** Master-document subdocument entry (§12). */
export interface SubdocumentEntry {
  id: string;
  path: string;
  title: string;
  expanded: boolean;
  locked: boolean;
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

<<<<<<<< HEAD:plugins/document/functions/styles/document-styles.ts
import type { PartialUndefined } from '../../omit-undefined';
import type { CharacterFormat } from '../character-format';
import type { ParagraphFormat } from '../paragraph-format';
import { characterStyle } from './character-style';
import { paragraphStyle } from './paragraph-style';
========
/** Part 1 of 2 — split from ../styles.ts; entry re-exports all parts. */
import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import {
  type CharacterFormat,
  characterFormatStyle,
  EMPTY_CHARACTER_FORMAT,
  normalizeCharacterFormat,
} from '../character-format';
import {
  EMPTY_PARAGRAPH_FORMAT,
  normalizeParagraphFormat,
  type ParagraphFormat,
  paragraphFormatStyle,
} from '../paragraph-format';
>>>>>>>> origin/agent/strangler-database:plugins/document/functions/styles/part-01.ts

export type DocumentStyleKind = 'paragraph' | 'character';

export type StyleTextAlign = 'left' | 'center' | 'right' | 'justify';

/** Character properties a style can carry beyond CharacterFormat. */
export interface StyleCharacter {
  bold: boolean | null;
  italic: boolean | null;
  underline: boolean | null;
  allCaps: boolean | null;
  smallCaps: boolean | null;
  /** Font colour (Word theme accent resolved to a concrete hex). */
  color: string | null;
  format: PartialUndefined<CharacterFormat>;
}

export interface DocumentStyle {
  id: string;
  name: string;
  kind: DocumentStyleKind;
  /** Style this one inherits from; null = document defaults. */
  basedOn: string | null;
  /** Style applied to the following paragraph (Word "style for following paragraph"). */
  next: string | null;
  /** Shown in the Quick Styles gallery. */
  quickStyle: boolean;
  /** Shown in the Styles pane "Recommended" filter. */
  recommended: boolean;
  textAlign: StyleTextAlign | null;
  paragraph: PartialUndefined<ParagraphFormat>;
  character: Partial<StyleCharacter>;
  /** Keyboard shortcut that applies the style, e.g. `Mod-Alt-5`. */
  shortcut: string | null;
  /** Restricted: hidden from the gallery and Styles pane lists. */
  hidden: boolean;
  /** Recommended-order priority in the Styles pane (lower first). */
  priority: number;
  /** User-defined style, or a user override of a built-in. */
  custom: boolean;
  /** Linked twin of the opposite kind (Word linked paragraph+character). */
  linkedId?: string | null | undefined;
  /** Latent (semi-hidden): surfaces in Recommended/gallery once used. */
  latent?: boolean | undefined;
  /** Latent style becomes visible after first use (Word unhideWhenUsed). */
  unhideWhenUsed?: boolean | undefined;
}

export interface ResolvedDocumentStyle {
  style: DocumentStyle;
  textAlign: StyleTextAlign | null;
  paragraph: ParagraphFormat;
  character: StyleCharacter & { format: CharacterFormat };
}

export const EMPTY_STYLE_CHARACTER: StyleCharacter = {
  bold: null,
  italic: null,
  underline: null,
  allCaps: null,
  smallCaps: null,
  color: null,
  format: {},
};

/** Latent built-in: hidden from Recommended/gallery until first used. */
export const LATENT: Partial<DocumentStyle> = {
  quickStyle: false,
  recommended: false,
  latent: true,
  unhideWhenUsed: true,
  priority: 500,
};

/**
 * Word's built-in Quick Styles (default template values, accent
 * colour #2e74b5): Normal carries the document defaults (11pt, 1.08
 * line spacing, 8pt after), headings/Title/Quote inherit from it.
 */
export const DOCUMENT_STYLES: DocumentStyle[] = [
  paragraphStyle('normal', 'Normal', {
    basedOn: null,
    paragraph: {
      lineSpacingMode: 'multiple',
      lineSpacingMultiple: 1.08,
      spaceAfterPt: 8,
    },
    character: { format: { fontSizePt: 11 } },
  }),
  paragraphStyle('no-spacing', 'No Spacing', {
    paragraph: { lineSpacingMode: 'multiple', lineSpacingMultiple: 1, spaceAfterPt: 0 },
  }),
  paragraphStyle('title', 'Title', {
    linkedId: 'title-char',
    paragraph: { spaceAfterPt: 4, keepWithNext: true, outlineLevel: 1 },
    character: { color: '#000000', format: { fontSizePt: 28, spacingPt: -0.5 } },
  }),
  paragraphStyle('subtitle', 'Subtitle', {
    paragraph: { spaceAfterPt: 8, keepWithNext: true },
    character: { color: '#595959', format: { fontSizePt: 16 } },
  }),
  paragraphStyle('heading-1', 'Heading 1', {
    linkedId: 'heading-1-char',
    next: 'normal',
    paragraph: { spaceBeforePt: 12, spaceAfterPt: 2, keepWithNext: true, outlineLevel: 1 },
    character: { color: '#2e74b5', format: { fontSizePt: 16 } },
  }),
  paragraphStyle('heading-2', 'Heading 2', {
    linkedId: 'heading-2-char',
    paragraph: { spaceBeforePt: 2, spaceAfterPt: 2, keepWithNext: true, outlineLevel: 2 },
    character: { color: '#2e74b5', format: { fontSizePt: 13 } },
  }),
  paragraphStyle('heading-3', 'Heading 3', {
    linkedId: 'heading-3-char',
    paragraph: { spaceBeforePt: 2, spaceAfterPt: 2, keepWithNext: true, outlineLevel: 3 },
    character: { color: '#1f4d78', format: { fontSizePt: 12 } },
  }),
  paragraphStyle('heading-4', 'Heading 4', {
    recommended: false,
    paragraph: { spaceBeforePt: 2, spaceAfterPt: 2, keepWithNext: true, outlineLevel: 4 },
    character: { italic: true, color: '#2e74b5', format: { fontSizePt: 11 } },
  }),
  paragraphStyle('heading-5', 'Heading 5', {
    recommended: false,
    paragraph: { spaceBeforePt: 2, spaceAfterPt: 2, keepWithNext: true, outlineLevel: 5 },
    character: { color: '#2e74b5', format: { fontSizePt: 11 } },
  }),
  paragraphStyle('heading-6', 'Heading 6', {
    recommended: false,
    paragraph: { spaceBeforePt: 2, spaceAfterPt: 2, keepWithNext: true, outlineLevel: 6 },
    character: { italic: true, color: '#595959', format: { fontSizePt: 11 } },
  }),
  paragraphStyle('quote', 'Quote', {
    linkedId: 'quote-char',
    textAlign: 'center',
    paragraph: { spaceBeforePt: 10, spaceAfterPt: 10 },
    character: { italic: true, color: '#404040', format: { fontSizePt: 14 } },
  }),
  paragraphStyle('intense-quote', 'Intense Quote', {
    paragraph: {
      spaceBeforePt: 10,
      spaceAfterPt: 10,
      indentLeftCm: 1.27,
      indentRightCm: 1.27,
      borderPreset: 'top',
      borderColor: '#2e74b5',
      borderWidthPt: 1,
      borderStyle: 'solid',
    },
    character: { italic: true, color: '#2e74b5', format: { fontSizePt: 12 } },
  }),
  paragraphStyle('list-paragraph', 'List Paragraph', {
    quickStyle: false,
    paragraph: { indentLeftCm: 1.27 },
  }),
  paragraphStyle('caption', 'Caption', {
    linkedId: 'caption-char',
    quickStyle: false,
    paragraph: { spaceBeforePt: 6, spaceAfterPt: 6 },
    character: { italic: true, color: '#595959', format: { fontSizePt: 9 } },
  }),
  characterStyle('emphasis', 'Emphasis', { italic: true }),
  characterStyle('intense-emphasis', 'Intense Emphasis', {
    italic: true,
    color: '#2e74b5',
  }),
  characterStyle('strong', 'Strong', { bold: true }),
  characterStyle('subtle-emphasis', 'Subtle Emphasis', {
    italic: true,
    color: '#595959',
  }),
  characterStyle('subtle-reference', 'Subtle Reference', {
    smallCaps: true,
    color: '#595959',
  }),
  characterStyle('intense-reference', 'Intense Reference', {
    bold: true,
    underline: true,
    color: '#2e74b5',
    format: {},
  }),
  characterStyle('book-title', 'Book Title', {
    bold: true,
    smallCaps: true,
    color: '#595959',
  }),
  // --- §13 full built-in catalogue (latent until used, Word defaults) ---
  paragraphStyle('heading-7', 'Heading 7', {
    ...LATENT,
    paragraph: { spaceBeforePt: 2, spaceAfterPt: 2, keepWithNext: true, outlineLevel: 7 },
    character: { italic: true, color: '#595959', format: { fontSizePt: 11 } },
  }),
  paragraphStyle('heading-8', 'Heading 8', {
    ...LATENT,
    paragraph: { spaceBeforePt: 2, spaceAfterPt: 2, keepWithNext: true, outlineLevel: 8 },
    character: { color: '#595959', format: { fontSizePt: 11 } },
  }),
  paragraphStyle('heading-9', 'Heading 9', {
    ...LATENT,
    paragraph: { spaceBeforePt: 2, spaceAfterPt: 2, keepWithNext: true, outlineLevel: 9 },
    character: { italic: true, color: '#404040', format: { fontSizePt: 11 } },
  }),
  paragraphStyle('body-text', 'Body Text', {
    ...LATENT,
    paragraph: { spaceAfterPt: 6, lineSpacingMode: 'multiple', lineSpacingMultiple: 1.15 },
  }),
  paragraphStyle('body-text-2', 'Body Text 2', {
    ...LATENT,
    basedOn: 'body-text',
    paragraph: { spaceAfterPt: 6 },
    character: { format: { fontSizePt: 12 } },
  }),
  paragraphStyle('body-text-3', 'Body Text 3', {
    ...LATENT,
    basedOn: 'body-text',
    paragraph: { spaceAfterPt: 6 },
    character: { format: { fontSizePt: 10 } },
  }),
  paragraphStyle('body-text-indent', 'Body Text Indent', {
    ...LATENT,
    basedOn: 'body-text',
    paragraph: { indentLeftCm: 1.27, spaceAfterPt: 6 },
  }),
  paragraphStyle('header', 'Header', {
    ...LATENT,
    next: 'header',
    paragraph: {
      spaceAfterPt: 0,
      tabStops: [
        { positionCm: 8.25, alignment: 'center', leader: 'none' },
        { positionCm: 16.5, alignment: 'right', leader: 'none' },
      ],
    },
  }),
  paragraphStyle('footer', 'Footer', {
    ...LATENT,
    next: 'footer',
    paragraph: {
      spaceAfterPt: 0,
      tabStops: [
        { positionCm: 8.25, alignment: 'center', leader: 'none' },
        { positionCm: 16.5, alignment: 'right', leader: 'none' },
      ],
    },
  }),
  paragraphStyle('footnote-text', 'Footnote Text', {
    ...LATENT,
    next: 'footnote-text',
    paragraph: { spaceAfterPt: 0, lineSpacingMode: 'multiple', lineSpacingMultiple: 1 },
    character: { format: { fontSizePt: 10 } },
  }),
  paragraphStyle('endnote-text', 'Endnote Text', {
    ...LATENT,
    basedOn: 'footnote-text',
    next: 'endnote-text',
  }),
  paragraphStyle('bibliography', 'Bibliography', {
    ...LATENT,
    next: 'bibliography',
    paragraph: { indentLeftCm: 1.27, firstLineIndentCm: -1.27, spaceAfterPt: 6 },
  }),
  paragraphStyle('table-of-figures', 'Table of Figures', {
    ...LATENT,
    next: 'table-of-figures',
    paragraph: { spaceAfterPt: 5 },
  }),
  paragraphStyle('table-of-authorities', 'Table of Authorities', {
    ...LATENT,
    next: 'table-of-authorities',
    paragraph: { spaceAfterPt: 5 },
  }),
  paragraphStyle('line-number', 'Line Number', {
    ...LATENT,
    next: 'line-number',
    paragraph: { spaceAfterPt: 0 },
    character: { color: '#595959', format: { fontSizePt: 9 } },
  }),
  paragraphStyle('salutation', 'Salutation', { ...LATENT, next: 'normal' }),
  paragraphStyle('closing', 'Closing', { ...LATENT, next: 'normal' }),
  paragraphStyle('signature', 'Signature', { ...LATENT, next: 'normal' }),
  paragraphStyle('address', 'Address', {
    ...LATENT,
    next: 'address',
    paragraph: { spaceAfterPt: 0, lineSpacingMode: 'multiple', lineSpacingMultiple: 1 },
  }),
  paragraphStyle('date', 'Date', { ...LATENT, next: 'normal' }),
  paragraphStyle('macro-text', 'Macro Text', {
    ...LATENT,
    next: 'macro-text',
    paragraph: { spaceAfterPt: 0, lineSpacingMode: 'multiple', lineSpacingMultiple: 1 },
    character: { format: { fontFamily: 'DejaVu Sans Mono', fontSizePt: 10 } },
  }),
  paragraphStyle('plain-text', 'Plain Text', {
    ...LATENT,
    next: 'plain-text',
    paragraph: { spaceAfterPt: 0, lineSpacingMode: 'multiple', lineSpacingMultiple: 1 },
    character: { format: { fontFamily: 'DejaVu Sans Mono', fontSizePt: 10 } },
  }),
  paragraphStyle('html-preformatted', 'HTML Preformatted', {
    ...LATENT,
    next: 'html-preformatted',
    paragraph: { spaceAfterPt: 0, lineSpacingMode: 'multiple', lineSpacingMultiple: 1 },
    character: { format: { fontFamily: 'DejaVu Sans Mono', fontSizePt: 10 } },
  }),
  paragraphStyle('annotation-text', 'Annotation Text', {
    ...LATENT,
    next: 'annotation-text',
    character: { format: { fontSizePt: 10 } },
  }),
  paragraphStyle('envelope-address', 'Envelope Address', {
    ...LATENT,
    next: 'envelope-address',
    paragraph: { indentLeftCm: 5.08, spaceAfterPt: 0 },
  }),
  paragraphStyle('envelope-return', 'Envelope Return', {
    ...LATENT,
    next: 'envelope-return',
    paragraph: { spaceAfterPt: 0 },
    character: { format: { fontSizePt: 10 } },
  }),
  paragraphStyle('normal-table', 'Normal Table', {
    ...LATENT,
    next: 'normal-table',
    paragraph: { spaceAfterPt: 0, lineSpacingMode: 'multiple', lineSpacingMultiple: 1 },
  }),
  paragraphStyle('normal-object', 'Normal Object', { ...LATENT, next: 'normal-object' }),
  paragraphStyle('no-list', 'No List', { ...LATENT, next: 'no-list' }),
  // TOC 1-9 / Index 1-9 (generated-entry styles, indent per level).
  ...Array.from({ length: 9 }, (_, i) =>
    paragraphStyle(`toc-${i + 1}`, `TOC ${i + 1}`, {
      ...LATENT,
      next: `toc-${i + 1}`,
      paragraph: {
        indentLeftCm: Number((i * 0.64).toFixed(2)),
        spaceAfterPt: i === 0 ? 5 : 0,
        ...(i === 0 ? { keepWithNext: true } : {}),
      },
      ...(i === 0 ? { character: { bold: true } } : {}),
    }),
  ),
  ...Array.from({ length: 9 }, (_, i) =>
    paragraphStyle(`index-${i + 1}`, `Index ${i + 1}`, {
      ...LATENT,
      next: `index-${i + 1}`,
      paragraph: {
        indentLeftCm: Number((i * 0.64).toFixed(2)),
        firstLineIndentCm: -0.64,
        spaceAfterPt: 0,
      },
      character: { format: { fontSizePt: 10 } },
    }),
  ),
  // Character styles beyond the Quick Styles gallery.
  characterStyle('hyperlink', 'Hyperlink', { underline: true, color: '#0563c1' }, { ...LATENT }),
  characterStyle(
    'followed-hyperlink',
    'Followed Hyperlink',
    { underline: true, color: '#954f72' },
    { ...LATENT },
  ),
  characterStyle(
    'html-code',
    'HTML Code',
    { format: { fontFamily: 'DejaVu Sans Mono', fontSizePt: 10 } },
    { ...LATENT },
  ),
  characterStyle(
    'footnote-reference',
    'Footnote Reference',
    { format: { fontSizePt: 8 } },
    { ...LATENT },
  ),
  characterStyle(
    'endnote-reference',
    'Endnote Reference',
    { format: { fontSizePt: 8 } },
    { ...LATENT },
  ),
  characterStyle(
    'annotation-reference',
    'Annotation Reference',
    { format: { fontSizePt: 8 } },
    { ...LATENT },
  ),
  characterStyle('page-number', 'Page Number', {}, { ...LATENT }),
  characterStyle(
    'line-number-char',
    'Line Number Char',
    { color: '#595959', format: { fontSizePt: 9 } },
    { ...LATENT },
  ),
  characterStyle('normal-char', 'Normal Char', {}, { ...LATENT }),
  // Linked character twins (applying the paragraph style to a partial
  // selection applies the twin; Word linked-style behaviour).
  characterStyle(
    'title-char',
    'Title Char',
    { color: '#000000', format: { fontSizePt: 28, spacingPt: -0.5 } },
    { ...LATENT, linkedId: 'title' },
  ),
  characterStyle(
    'heading-1-char',
    'Heading 1 Char',
    { color: '#2e74b5', format: { fontSizePt: 16 } },
    { ...LATENT, linkedId: 'heading-1' },
  ),
  characterStyle(
    'heading-2-char',
    'Heading 2 Char',
    { color: '#2e74b5', format: { fontSizePt: 13 } },
    { ...LATENT, linkedId: 'heading-2' },
  ),
  characterStyle(
    'heading-3-char',
    'Heading 3 Char',
    { color: '#1f4d78', format: { fontSizePt: 12 } },
    { ...LATENT, linkedId: 'heading-3' },
  ),
  characterStyle(
    'quote-char',
    'Quote Char',
    { italic: true, color: '#404040', format: { fontSizePt: 14 } },
    { ...LATENT, linkedId: 'quote' },
  ),
  characterStyle(
    'caption-char',
    'Caption Char',
    { italic: true, color: '#595959', format: { fontSizePt: 9 } },
    { ...LATENT, linkedId: 'caption' },
  ),
];

DOCUMENT_STYLES.forEach((style, index) => {
  if (!style.latent) style.priority = index + 1;
});

export const STYLES_BY_ID = new Map(DOCUMENT_STYLES.map((style) => [style.id, style]));

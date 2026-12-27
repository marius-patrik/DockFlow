/**
 * Document styles (Word Home > Styles): the built-in Quick Styles
 * catalogue as data. A paragraph style is stored as a `styleId` attr
 * on paragraph/heading nodes, a character style as the
 * `characterStyle` mark; neither bakes formatting into the document.
 * Rendering resolves the style through its based-on chain and layers
 * direct formatting on top, in the editor (inline CSS) and on the
 * server (Typst style functions emitted by the serializer). Pure
 * helpers shared by the editor extension and the Typst serializer.
 */

import type { PartialUndefined } from '../omit-undefined';
import {
  type CharacterFormat,
  characterFormatStyle,
  EMPTY_CHARACTER_FORMAT,
  normalizeCharacterFormat,
} from './character-format';
import {
  EMPTY_PARAGRAPH_FORMAT,
  normalizeParagraphFormat,
  type ParagraphFormat,
  paragraphFormatStyle,
  typstLeading,
} from './paragraph-format';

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

const EMPTY_STYLE_CHARACTER: StyleCharacter = {
  bold: null,
  italic: null,
  underline: null,
  allCaps: null,
  smallCaps: null,
  color: null,
  format: {},
};

function paragraphStyle(
  id: string,
  name: string,
  partial: Partial<DocumentStyle> = {},
): DocumentStyle {
  return {
    id,
    name,
    kind: 'paragraph',
    basedOn: 'normal',
    next: 'normal',
    quickStyle: true,
    recommended: true,
    textAlign: null,
    paragraph: {},
    character: {},
    shortcut: null,
    hidden: false,
    priority: 100,
    custom: false,
    ...partial,
  };
}

function characterStyle(
  id: string,
  name: string,
  character: Partial<StyleCharacter>,
  partial: Partial<DocumentStyle> = {},
): DocumentStyle {
  return {
    id,
    name,
    kind: 'character',
    basedOn: null,
    next: null,
    quickStyle: true,
    recommended: true,
    textAlign: null,
    paragraph: {},
    character,
    shortcut: null,
    hidden: false,
    priority: 100,
    custom: false,
    ...partial,
  };
}

/** Latent built-in: hidden from Recommended/gallery until first used. */
const LATENT: Partial<DocumentStyle> = {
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

const STYLES_BY_ID = new Map(DOCUMENT_STYLES.map((style) => [style.id, style]));

/**
 * Built-ins merged with the document's custom styles. A custom entry
 * with a built-in id overrides it (Word modify/reset); new user
 * styles append in priority order.
 */
export function styleCatalogue(custom: DocumentStyle[] = []): DocumentStyle[] {
  if (!custom.length) return DOCUMENT_STYLES;
  const overrides = new Map(custom.map((style) => [style.id, style]));
  const merged = DOCUMENT_STYLES.map((style) => overrides.get(style.id) ?? style);
  const added = custom
    .filter((style) => !STYLES_BY_ID.has(style.id))
    .sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name));
  return [...merged, ...added];
}

export function documentStyle(
  id: unknown,
  catalogue: DocumentStyle[] = DOCUMENT_STYLES,
): DocumentStyle | null {
  if (typeof id !== 'string') return null;
  if (catalogue === DOCUMENT_STYLES) return STYLES_BY_ID.get(id) ?? null;
  return catalogue.find((style) => style.id === id) ?? null;
}

/** Valid style id of the given kind, else null (unknown ids never render). */
export function normalizeStyleId(
  id: unknown,
  kind: DocumentStyleKind,
  catalogue: DocumentStyle[] = DOCUMENT_STYLES,
): string | null {
  const style = documentStyle(id, catalogue);
  return style && style.kind === kind ? style.id : null;
}

/** Shape of a user style id; survives HTML before definitions load. */
export function isUserStyleId(id: unknown): id is string {
  return typeof id === 'string' && /^user-[a-z0-9][a-z0-9-]{0,60}$/.test(id);
}

export function headingStyleId(level: number): string {
  return `heading-${Math.min(9, Math.max(1, Math.round(level)))}`;
}

/**
 * Resolve a style through its based-on chain (cycle-safe): nearer
 * styles win per property. Returns null for unknown ids.
 */
export function resolveDocumentStyle(
  id: unknown,
  catalogue: DocumentStyle[] = DOCUMENT_STYLES,
): ResolvedDocumentStyle | null {
  const style = documentStyle(id, catalogue);
  if (!style) return null;
  const chain: DocumentStyle[] = [];
  const seen = new Set<string>();
  let current: DocumentStyle | null = style;
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    chain.unshift(current);
    current = current.basedOn ? documentStyle(current.basedOn, catalogue) : null;
  }
  let textAlign: StyleTextAlign | null = null;
  const paragraph: Record<string, unknown> = { ...EMPTY_PARAGRAPH_FORMAT };
  const character: StyleCharacter = { ...EMPTY_STYLE_CHARACTER, format: {} };
  const format: Record<string, unknown> = { ...EMPTY_CHARACTER_FORMAT };
  for (const entry of chain) {
    if (entry.textAlign) textAlign = entry.textAlign;
    Object.assign(paragraph, entry.paragraph);
    const { format: entryFormat, ...flags } = entry.character;
    Object.assign(character, flags);
    Object.assign(format, entryFormat ?? {});
  }
  return {
    style,
    textAlign,
    paragraph: normalizeParagraphFormat(paragraph),
    character: { ...character, format: normalizeCharacterFormat(format) },
  };
}

/** Inline CSS for a style's character properties (editor rendering). */
export function styleCharacterCss(resolved: ResolvedDocumentStyle): string {
  const { character } = resolved;
  const parts: string[] = [];
  if (character.bold) parts.push('font-weight: 700');
  if (character.italic) parts.push('font-style: italic');
  if (character.underline) parts.push('text-decoration-line: underline');
  if (character.allCaps) parts.push('text-transform: uppercase');
  if (character.smallCaps) parts.push('font-variant-caps: small-caps');
  if (character.color) parts.push(`color: ${character.color}`);
  const formatCss = characterFormatStyle(character.format);
  if (formatCss) parts.push(formatCss);
  return parts.join('; ');
}

/**
 * Inline CSS for a paragraph style: resolved paragraph + character
 * properties. Direct formatting layers after this in the editor, so
 * it wins per property. Normal is the document default and renders
 * nothing (page setup drives size/spacing), matching Word where
 * Normal is the baseline other styles deviate from.
 */
export function paragraphStyleCss(
  id: unknown,
  catalogue: DocumentStyle[] = DOCUMENT_STYLES,
): string {
  const resolved = resolveDocumentStyle(id, catalogue);
  if (
    resolved?.style.kind !== 'paragraph' ||
    (resolved.style.id === 'normal' && !resolved.style.custom)
  ) {
    return '';
  }
  const parts: string[] = [];
  const paragraphCss = paragraphFormatStyle(resolved.paragraph);
  if (paragraphCss) parts.push(paragraphCss);
  if (resolved.textAlign) parts.push(`text-align: ${resolved.textAlign}`);
  const characterCss = styleCharacterCss(resolved);
  if (characterCss) parts.push(characterCss);
  return parts.join('; ');
}

/** Inline CSS for a character style mark. */
export function characterStyleCss(
  id: unknown,
  catalogue: DocumentStyle[] = DOCUMENT_STYLES,
): string {
  const resolved = resolveDocumentStyle(id, catalogue);
  if (resolved?.style.kind !== 'character') return '';
  return styleCharacterCss(resolved);
}

/** Typst function name a style serialises to, e.g. `dockflow-style-title`. */
export function typstStyleFunction(id: string): string {
  return `dockflow-style-${id}`;
}

function typstTextArgs(resolved: ResolvedDocumentStyle): string[] {
  const { character } = resolved;
  const args: string[] = [];
  if (character.format.fontFamily) args.push(`font: "${character.format.fontFamily}"`);
  if (character.format.fontSizePt) args.push(`size: ${character.format.fontSizePt}pt`);
  if (character.color) args.push(`fill: rgb("${character.color}")`);
  if (character.format.spacingPt) args.push(`tracking: ${character.format.spacingPt}pt`);
  return args;
}

function typstCharacterWrap(resolved: ResolvedDocumentStyle, body: string): string {
  const { character } = resolved;
  let out = body;
  if (character.smallCaps) out = `#smallcaps[${out}]`;
  if (character.allCaps) out = `#upper[${out}]`;
  if (character.underline) out = `#underline[${out}]`;
  if (character.italic) out = `#emph[${out}]`;
  if (character.bold) out = `#strong[${out}]`;
  const textArgs = typstTextArgs(resolved);
  if (textArgs.length) out = `#text(${textArgs.join(', ')})[${out}]`;
  return out;
}

/** Paragraph-level Typst wrapping (align/par/block) for a style. */
function typstParagraphWrap(resolved: ResolvedDocumentStyle, body: string): string {
  let out = body;
  if (resolved.textAlign && resolved.textAlign !== 'justify') {
    out = `#align(${resolved.textAlign})[${out}]`;
  }
  const parArgs: string[] = [];
  const leading = typstLeading(resolved.paragraph);
  if (leading) parArgs.push(`leading: ${leading}`);
  if (resolved.textAlign === 'justify') parArgs.push('justify: true');
  if (resolved.paragraph.firstLineIndentCm) {
    parArgs.push(`first-line-indent: ${resolved.paragraph.firstLineIndentCm.toFixed(2)}cm`);
  }
  if (parArgs.length) out = `#par(${parArgs.join(', ')})[${out}]`;
  const blockArgs: string[] = [];
  if (resolved.paragraph.spaceBeforePt) {
    blockArgs.push(`above: ${resolved.paragraph.spaceBeforePt}pt`);
  }
  if (resolved.paragraph.spaceAfterPt) {
    blockArgs.push(`below: ${resolved.paragraph.spaceAfterPt}pt`);
  }
  if (resolved.paragraph.keepWithNext) blockArgs.push('sticky: true');
  const inset: string[] = [];
  if (resolved.paragraph.indentLeftCm) {
    inset.push(`left: ${resolved.paragraph.indentLeftCm.toFixed(2)}cm`);
  }
  if (resolved.paragraph.indentRightCm) {
    inset.push(`right: ${resolved.paragraph.indentRightCm.toFixed(2)}cm`);
  }
  if (inset.length) blockArgs.push(`inset: (${inset.join(', ')})`);
  if (resolved.paragraph.borderPreset === 'top' && resolved.paragraph.borderColor) {
    blockArgs.push(
      `stroke: (top: (paint: rgb("${resolved.paragraph.borderColor}"), thickness: ${resolved.paragraph.borderWidthPt ?? 0.5}pt))`,
    );
    if (!inset.length) blockArgs.push('inset: (top: 6pt)');
  }
  if (blockArgs.length) out = `#block(${blockArgs.join(', ')})[${out}]`;
  return out;
}

/**
 * Typst `#let` definitions for the given styles, resolved through
 * based-on. Paragraph styles wrap in block/par/align; character
 * styles wrap the run. The serializer emits these once per document
 * and calls `#dockflow-style-<id>[…]` per styled block/run, so the
 * style name round-trips instead of flattening to direct formatting.
 */
export function typstStyleDefinitions(
  ids: Iterable<string>,
  catalogue: DocumentStyle[] = DOCUMENT_STYLES,
): string[] {
  const definitions: string[] = [];
  for (const id of [...new Set(ids)].sort()) {
    const resolved = resolveDocumentStyle(id, catalogue);
    if (!resolved || (resolved.style.id === 'normal' && !resolved.style.custom)) continue;
    let body = typstCharacterWrap(resolved, '#body');
    if (resolved.style.kind === 'paragraph') body = typstParagraphWrap(resolved, body);
    // The right-hand side of #let is code mode: the outermost call
    // takes no leading # (inner content brackets are markup again).
    definitions.push(`#let ${typstStyleFunction(id)}(body) = ${body.replace(/^#/, '')}`);
  }
  return definitions;
}

interface StyleDocNode {
  type?: string | undefined;
  attrs?: Record<string, unknown>;
  marks?: Array<{ type?: string | undefined; attrs?: Record<string, unknown> }>;
  content?: StyleDocNode[];
}

/** Style ids used anywhere in a Tiptap JSON document (Styles pane "in use"). */
export function stylesInUse(
  doc: unknown,
  catalogue: DocumentStyle[] = DOCUMENT_STYLES,
): Set<string> {
  const used = new Set<string>();
  const walk = (node: StyleDocNode | null | undefined) => {
    if (!node || typeof node !== 'object') return;
    const paragraphStyleId = normalizeStyleId(node.attrs?.styleId, 'paragraph', catalogue);
    if (paragraphStyleId) used.add(paragraphStyleId);
    if (node.type === 'heading') {
      used.add(headingStyleId(Number(node.attrs?.level ?? 1)));
    }
    for (const mark of node.marks ?? []) {
      if (mark.type === 'characterStyle') {
        const id = normalizeStyleId(mark.attrs?.styleId, 'character', catalogue);
        if (id) used.add(id);
      }
    }
    for (const child of node.content ?? []) walk(child);
  };
  walk(doc as StyleDocNode);
  return used;
}

// ---------------------------------------------------------------------------
// User styles: create / modify / manage / organizer (Word Styles pane).
// Custom styles are document data; normalize is the trust boundary for
// state, organizer files and the Typst marker.
// ---------------------------------------------------------------------------

function recordOf(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function pickKnown<T extends object>(
  raw: Record<string, unknown>,
  empty: T,
  normalize: (value: unknown) => T,
): Partial<T> {
  const normalized = normalize(raw) as Record<string, unknown>;
  const picked: Record<string, unknown> = {};
  for (const key of Object.keys(empty)) {
    if (key in raw && normalized[key] !== null && normalized[key] !== undefined) {
      picked[key] = normalized[key];
    }
  }
  return picked as Partial<T>;
}

function normalizeStyleCharacter(raw: unknown): Partial<StyleCharacter> {
  const source = recordOf(raw);
  const character: Partial<StyleCharacter> = {};
  for (const key of ['bold', 'italic', 'underline', 'allCaps', 'smallCaps'] as const) {
    if (typeof source[key] === 'boolean') character[key] = source[key];
  }
  if (typeof source.color === 'string' && /^#[0-9a-f]{6}$/i.test(source.color)) {
    character.color = source.color.toLowerCase();
  }
  const format = pickKnown(recordOf(source.format), EMPTY_CHARACTER_FORMAT, (value) =>
    normalizeCharacterFormat(value as Partial<CharacterFormat>),
  );
  if (Object.keys(format).length) character.format = format;
  return character;
}

const SHORTCUT_RE = /^(Mod|Ctrl|Cmd|Meta|Alt|Shift)(-(Mod|Ctrl|Cmd|Meta|Alt|Shift))*-[A-Za-z0-9]$/;

/**
 * Validate user style definitions from storage / organizer / Typst
 * marker. Built-in ids are kept as overrides; new ids must be
 * `user-*`. Based-on/next must resolve inside the merged catalogue
 * (same kind, never self) or fall back to Normal / the style itself.
 */
export function normalizeCustomStyles(input: unknown): DocumentStyle[] {
  if (!Array.isArray(input)) return [];
  const styles: DocumentStyle[] = [];
  const seen = new Set<string>();
  for (const entry of input.slice(0, 200)) {
    const raw = recordOf(entry);
    const id = typeof raw.id === 'string' ? raw.id : '';
    const builtin = STYLES_BY_ID.get(id);
    if ((!builtin && !isUserStyleId(id)) || seen.has(id)) continue;
    const kind: DocumentStyleKind =
      raw.kind === 'character' ? 'character' : (builtin?.kind ?? 'paragraph');
    if (builtin && builtin.kind !== kind) continue;
    const name =
      typeof raw.name === 'string' && raw.name.trim()
        ? raw.name.trim().slice(0, 80)
        : (builtin?.name ?? id);
    seen.add(id);
    styles.push({
      id,
      name,
      kind,
      basedOn: typeof raw.basedOn === 'string' ? raw.basedOn : (builtin?.basedOn ?? null),
      next: typeof raw.next === 'string' ? raw.next : (builtin?.next ?? null),
      quickStyle: typeof raw.quickStyle === 'boolean' ? raw.quickStyle : true,
      recommended: typeof raw.recommended === 'boolean' ? raw.recommended : true,
      textAlign: (['left', 'center', 'right', 'justify'] as const).includes(
        raw.textAlign as StyleTextAlign,
      )
        ? (raw.textAlign as StyleTextAlign)
        : null,
      paragraph:
        kind === 'paragraph'
          ? pickKnown(recordOf(raw.paragraph), EMPTY_PARAGRAPH_FORMAT, (value) =>
              normalizeParagraphFormat(value as Partial<ParagraphFormat>),
            )
          : {},
      character: normalizeStyleCharacter(raw.character),
      shortcut:
        typeof raw.shortcut === 'string' && SHORTCUT_RE.test(raw.shortcut) ? raw.shortcut : null,
      hidden: raw.hidden === true,
      priority:
        typeof raw.priority === 'number' && Number.isFinite(raw.priority)
          ? Math.min(1000, Math.max(0, Math.round(raw.priority)))
          : 100,
      custom: true,
      linkedId: typeof raw.linkedId === 'string' ? raw.linkedId : (builtin?.linkedId ?? null),
      latent: typeof raw.latent === 'boolean' ? raw.latent : (builtin?.latent ?? false),
      unhideWhenUsed:
        typeof raw.unhideWhenUsed === 'boolean'
          ? raw.unhideWhenUsed
          : (builtin?.unhideWhenUsed ?? false),
    });
  }
  const catalogue = styleCatalogue(styles);
  for (const style of styles) {
    const basedOn = documentStyle(style.basedOn, catalogue);
    style.basedOn =
      basedOn && basedOn.kind === style.kind && basedOn.id !== style.id
        ? basedOn.id
        : style.kind === 'paragraph' && style.id !== 'normal'
          ? 'normal'
          : null;
    const linked = documentStyle(style.linkedId, catalogue);
    style.linkedId = linked && linked.kind !== style.kind ? linked.id : null;
    const next = documentStyle(style.next, catalogue);
    style.next =
      next && next.kind === 'paragraph' ? next.id : style.kind === 'paragraph' ? 'normal' : null;
  }
  return styles;
}

/** Formatting captured from the editor selection (create/update style). */
export interface CapturedFormatting {
  paragraphStyleId: string;
  characterStyleId: string | null;
  textAlign: StyleTextAlign | null;
  paragraph: PartialUndefined<ParagraphFormat>;
  character: Partial<StyleCharacter>;
}

function slugify(name: string): string {
  const slug = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || 'style';
}

/** New user style from the selection's formatting (Word create style). */
export function styleFromSelection(
  name: string,
  kind: DocumentStyleKind,
  captured: CapturedFormatting,
  existing: DocumentStyle[],
  suffix: string,
): DocumentStyle {
  const base = `user-${slugify(name)}`;
  let id = `${base}-${
    suffix
      .replace(/[^a-z0-9]/gi, '')
      .toLowerCase()
      .slice(0, 8) || '1'
  }`;
  let counter = 2;
  while (existing.some((style) => style.id === id)) {
    id = `${base}-${counter}`;
    counter += 1;
  }
  return normalizeCustomStyles([
    {
      id,
      name: name.trim() || 'My style',
      kind,
      basedOn: kind === 'paragraph' ? captured.paragraphStyleId : captured.characterStyleId,
      next: kind === 'paragraph' ? 'normal' : null,
      quickStyle: true,
      recommended: true,
      textAlign: kind === 'paragraph' ? captured.textAlign : null,
      paragraph: kind === 'paragraph' ? captured.paragraph : {},
      character: captured.character,
      priority: 100 + existing.length,
    },
  ])[0];
}

/** Update a style's formatting to match the selection (keeps identity). */
export function styleUpdatedFromSelection(
  style: DocumentStyle,
  captured: CapturedFormatting,
): DocumentStyle {
  return normalizeCustomStyles([
    {
      ...style,
      textAlign: style.kind === 'paragraph' ? captured.textAlign : null,
      paragraph: style.kind === 'paragraph' ? captured.paragraph : {},
      character: captured.character,
    },
  ])[0];
}

/** Human readout lines for the Style inspector / Reveal formatting. */
export function styleDescription(resolved: ResolvedDocumentStyle): string[] {
  const { character, paragraph } = resolved;
  const lines: string[] = [];
  const font: string[] = [];
  if (character.format.fontFamily) font.push(character.format.fontFamily);
  if (character.format.fontSizePt) font.push(`${character.format.fontSizePt}pt`);
  if (character.bold) font.push('bold');
  if (character.italic) font.push('italic');
  if (character.underline) font.push('underline');
  if (character.allCaps) font.push('all caps');
  if (character.smallCaps) font.push('small caps');
  if (character.color) font.push(`colour ${character.color}`);
  if (font.length) lines.push(`Font: ${font.join(', ')}`);
  if (resolved.style.kind === 'paragraph') {
    const para: string[] = [];
    if (resolved.textAlign) para.push(`align ${resolved.textAlign}`);
    if (paragraph.lineSpacingMultiple) para.push(`line spacing ${paragraph.lineSpacingMultiple}`);
    if (paragraph.spaceBeforePt) para.push(`${paragraph.spaceBeforePt}pt before`);
    if (paragraph.spaceAfterPt) para.push(`${paragraph.spaceAfterPt}pt after`);
    if (paragraph.indentLeftCm) para.push(`left indent ${paragraph.indentLeftCm}cm`);
    if (paragraph.indentRightCm) para.push(`right indent ${paragraph.indentRightCm}cm`);
    if (paragraph.keepWithNext) para.push('keep with next');
    if (paragraph.outlineLevel) para.push(`outline level ${paragraph.outlineLevel}`);
    if (para.length) lines.push(`Paragraph: ${para.join(', ')}`);
  }
  const basedOn = resolved.style.basedOn ? documentStyle(resolved.style.basedOn)?.name : null;
  if (basedOn) lines.push(`Based on: ${basedOn}`);
  return lines;
}

/**
 * Stylesheet rules for custom styles, scoped to the editor surface.
 * Editing a definition restyles every instance live; direct
 * formatting stays inline and wins per property.
 */
export function customStyleCssRules(custom: DocumentStyle[]): string {
  const catalogue = styleCatalogue(custom);
  const rules: string[] = [];
  for (const style of custom) {
    const css =
      style.kind === 'paragraph'
        ? paragraphStyleCss(style.id, catalogue)
        : characterStyleCss(style.id, catalogue);
    if (!css) continue;
    const selector =
      style.kind === 'paragraph'
        ? `.dockflow-doc-editor [data-style-id="${style.id}"]`
        : `.dockflow-doc-editor span[data-character-style="${style.id}"]`;
    // A built-in override must beat the built-in inline CSS the
    // extension rendered; new user styles have no inline style CSS,
    // so direct formatting (inline) still wins over their rules.
    const declarations = STYLES_BY_ID.has(style.id)
      ? css
          .split('; ')
          .map((declaration) => `${declaration} !important`)
          .join('; ')
      : css;
    rules.push(`${selector} { ${declarations} }`);
  }
  return rules.join('\n');
}

/** Organizer export file content (Word Organizer equivalent). */
export function exportStylesJson(custom: DocumentStyle[]): string {
  return `${JSON.stringify({ version: 1, styles: custom }, null, 2)}\n`;
}

/** Parse an organizer file; returns normalised styles or null. */
export function importStylesJson(text: string): DocumentStyle[] | null {
  try {
    const parsed = JSON.parse(text) as { styles?: unknown | undefined };
    if (!parsed || !Array.isArray(parsed.styles)) return null;
    return normalizeCustomStyles(parsed.styles);
  } catch {
    return null;
  }
}

/** Merge imported styles into the document's set (import wins by id). */
export function mergeImportedStyles(
  current: DocumentStyle[],
  imported: DocumentStyle[],
): DocumentStyle[] {
  const byId = new Map(current.map((style) => [style.id, style]));
  for (const style of imported) byId.set(style.id, style);
  return normalizeCustomStyles([...byId.values()]);
}

export interface StyleShortcutEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

/** Does a keyboard event match a style shortcut like `Mod-Alt-5`? */
export function styleShortcutMatches(shortcut: string | null, event: StyleShortcutEvent): boolean {
  if (!shortcut || !SHORTCUT_RE.test(shortcut)) return false;
  const parts = shortcut.split('-');
  const key = parts[parts.length - 1].toLowerCase();
  const mods = new Set(parts.slice(0, -1));
  const mod = event.ctrlKey || event.metaKey;
  if (mods.has('Mod') || mods.has('Ctrl') || mods.has('Cmd') || mods.has('Meta')) {
    if (!mod) return false;
  } else if (mod) return false;
  if (mods.has('Alt') !== event.altKey) return false;
  if (mods.has('Shift') !== event.shiftKey) return false;
  return event.key.toLowerCase() === key;
}

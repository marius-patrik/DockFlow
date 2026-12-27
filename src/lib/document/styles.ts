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
  format: Partial<CharacterFormat>;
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
  paragraph: Partial<ParagraphFormat>;
  character: Partial<StyleCharacter>;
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
    ...partial,
  };
}

function characterStyle(
  id: string,
  name: string,
  character: Partial<StyleCharacter>,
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
  };
}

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
    paragraph: { spaceAfterPt: 4, keepWithNext: true, outlineLevel: 1 },
    character: { color: '#000000', format: { fontSizePt: 28, spacingPt: -0.5 } },
  }),
  paragraphStyle('subtitle', 'Subtitle', {
    paragraph: { spaceAfterPt: 8, keepWithNext: true },
    character: { color: '#595959', format: { fontSizePt: 16 } },
  }),
  paragraphStyle('heading-1', 'Heading 1', {
    next: 'normal',
    paragraph: { spaceBeforePt: 12, spaceAfterPt: 2, keepWithNext: true, outlineLevel: 1 },
    character: { color: '#2e74b5', format: { fontSizePt: 16 } },
  }),
  paragraphStyle('heading-2', 'Heading 2', {
    paragraph: { spaceBeforePt: 2, spaceAfterPt: 2, keepWithNext: true, outlineLevel: 2 },
    character: { color: '#2e74b5', format: { fontSizePt: 13 } },
  }),
  paragraphStyle('heading-3', 'Heading 3', {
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
];

const STYLES_BY_ID = new Map(DOCUMENT_STYLES.map((style) => [style.id, style]));

export function documentStyle(id: unknown): DocumentStyle | null {
  return typeof id === 'string' ? (STYLES_BY_ID.get(id) ?? null) : null;
}

/** Valid style id of the given kind, else null (unknown ids never render). */
export function normalizeStyleId(id: unknown, kind: DocumentStyleKind): string | null {
  const style = documentStyle(id);
  return style && style.kind === kind ? style.id : null;
}

export function headingStyleId(level: number): string {
  return `heading-${Math.min(6, Math.max(1, Math.round(level)))}`;
}

/**
 * Resolve a style through its based-on chain (cycle-safe): nearer
 * styles win per property. Returns null for unknown ids.
 */
export function resolveDocumentStyle(id: unknown): ResolvedDocumentStyle | null {
  const style = documentStyle(id);
  if (!style) return null;
  const chain: DocumentStyle[] = [];
  const seen = new Set<string>();
  let current: DocumentStyle | null = style;
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    chain.unshift(current);
    current = current.basedOn ? documentStyle(current.basedOn) : null;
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
export function paragraphStyleCss(id: unknown): string {
  const resolved = resolveDocumentStyle(id);
  if (resolved?.style.kind !== 'paragraph' || resolved.style.id === 'normal') {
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
export function characterStyleCss(id: unknown): string {
  const resolved = resolveDocumentStyle(id);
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
export function typstStyleDefinitions(ids: Iterable<string>): string[] {
  const definitions: string[] = [];
  for (const id of [...new Set(ids)].sort()) {
    const resolved = resolveDocumentStyle(id);
    if (!resolved || resolved.style.id === 'normal') continue;
    let body = typstCharacterWrap(resolved, '#body');
    if (resolved.style.kind === 'paragraph') body = typstParagraphWrap(resolved, body);
    // The right-hand side of #let is code mode: the outermost call
    // takes no leading # (inner content brackets are markup again).
    definitions.push(`#let ${typstStyleFunction(id)}(body) = ${body.replace(/^#/, '')}`);
  }
  return definitions;
}

interface StyleDocNode {
  type?: string;
  attrs?: Record<string, unknown>;
  marks?: Array<{ type?: string; attrs?: Record<string, unknown> }>;
  content?: StyleDocNode[];
}

/** Style ids used anywhere in a Tiptap JSON document (Styles pane "in use"). */
export function stylesInUse(doc: unknown): Set<string> {
  const used = new Set<string>();
  const walk = (node: StyleDocNode | null | undefined) => {
    if (!node || typeof node !== 'object') return;
    const paragraphStyleId = normalizeStyleId(node.attrs?.styleId, 'paragraph');
    if (paragraphStyleId) used.add(paragraphStyleId);
    if (node.type === 'heading') {
      used.add(headingStyleId(Number(node.attrs?.level ?? 1)));
    }
    for (const mark of node.marks ?? []) {
      if (mark.type === 'characterStyle') {
        const id = normalizeStyleId(mark.attrs?.styleId, 'character');
        if (id) used.add(id);
      }
    }
    for (const child of node.content ?? []) walk(child);
  };
  walk(doc as StyleDocNode);
  return used;
}

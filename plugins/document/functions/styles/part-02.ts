/** Part 2 of 2 — split from ../styles.ts; entry re-exports all parts. */
import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import {
  type CharacterFormat,
  EMPTY_CHARACTER_FORMAT,
  normalizeCharacterFormat,
} from '../character-format';
import {
  EMPTY_PARAGRAPH_FORMAT,
  normalizeParagraphFormat,
  type ParagraphFormat,
  typstLeading,
} from '../paragraph-format';
import type {
  DocumentStyle,
  DocumentStyleKind,
  ResolvedDocumentStyle,
  StyleCharacter,
  StyleTextAlign,
} from './part-01';
import {
  characterStyleCss,
  DOCUMENT_STYLES,
  documentStyle,
  headingStyleId,
  isUserStyleId,
  normalizeStyleId,
  paragraphStyleCss,
  resolveDocumentStyle,
  STYLES_BY_ID,
  styleCatalogue,
} from './part-01';

/** Typst function name a style serialises to, e.g. `dockflow-style-title`. */
export function typstStyleFunction(id: string): string {
  return `dockflow-style-${id}`;
}

export function typstTextArgs(resolved: ResolvedDocumentStyle): string[] {
  const { character } = resolved;
  const args: string[] = [];
  if (character.format.fontFamily) args.push(`font: "${character.format.fontFamily}"`);
  if (character.format.fontSizePt) args.push(`size: ${character.format.fontSizePt}pt`);
  if (character.color) args.push(`fill: rgb("${character.color}")`);
  if (character.format.spacingPt) args.push(`tracking: ${character.format.spacingPt}pt`);
  return args;
}

export function typstCharacterWrap(resolved: ResolvedDocumentStyle, body: string): string {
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
export function typstParagraphWrap(resolved: ResolvedDocumentStyle, body: string): string {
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

export interface StyleDocNode {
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

export function recordOf(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

export function pickKnown<T extends object>(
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

export function normalizeStyleCharacter(raw: unknown): Partial<StyleCharacter> {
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

export const SHORTCUT_RE =
  /^(Mod|Ctrl|Cmd|Meta|Alt|Shift)(-(Mod|Ctrl|Cmd|Meta|Alt|Shift))*-[A-Za-z0-9]$/;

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

export function slugify(name: string): string {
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
  ])[0]!;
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
  ])[0]!;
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
    // Invalid organizer file: null is the import-failure contract.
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
  const key = parts[parts.length - 1]!.toLowerCase();
  const mods = new Set(parts.slice(0, -1));
  const mod = event.ctrlKey || event.metaKey;
  if (mods.has('Mod') || mods.has('Ctrl') || mods.has('Cmd') || mods.has('Meta')) {
    if (!mod) return false;
  } else if (mod) return false;
  if (mods.has('Alt') !== event.altKey) return false;
  if (mods.has('Shift') !== event.shiftKey) return false;
  return event.key.toLowerCase() === key;
}

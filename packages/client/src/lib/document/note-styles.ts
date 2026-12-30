import type { NoteEntry, NoteKind } from './references';

/**
 * Footnote/endnote text + reference styles (Word parity §7: "Footnote
 * text style, reference style").
 *
 * Pure engine. Word carries four built-in styles here: the paragraph
 * styles "Footnote Text" / "Endnote Text" (the note body, 10pt by
 * default) and the character styles "Footnote Reference" / "Endnote
 * Reference" (the mark in the body and at the head of the note,
 * superscript by default). Footnote and endnote styles are independent,
 * as in Word; editing one never touches the other.
 *
 * Normalisation is junk-tolerant (unknown keys dropped, out-of-range
 * values clamped), while `applyNoteStyleEdit` is the strict path used
 * by an editor dialog: an invalid field refuses the whole edit by name
 * instead of silently clamping what the user typed. OOXML style
 * definitions round-trip (`toOoxmlNoteStyleDefs` /
 * `fromOoxmlNoteStyleDefs`) so a .docx keeps the styles it arrived with.
 *
 * Contract: .agents/notes/requirements/document-references.md.
 */

export const NOTE_STYLE_ROLES = ['text', 'reference'] as const;
export type NoteStyleRole = (typeof NOTE_STYLE_ROLES)[number];

export const NOTE_STYLE_ALIGNMENTS = ['left', 'center', 'right', 'justify'] as const;
export type NoteStyleAlignment = (typeof NOTE_STYLE_ALIGNMENTS)[number];

export interface NoteTextStyle {
  /** Empty means inherit the document font. */
  fontFamily: string;
  fontSizePt: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  /** '#rrggbb', or empty for automatic colour. */
  color: string;
  alignment: NoteStyleAlignment;
  lineSpacing: number;
  spaceBeforePt: number;
  spaceAfterPt: number;
  firstLineIndentPt: number;
}

export interface NoteReferenceStyle {
  fontFamily: string;
  /** 0 means inherit the surrounding text size (Word default). */
  fontSizePt: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: string;
  superscript: boolean;
}

export interface NoteKindStyles {
  text: NoteTextStyle;
  reference: NoteReferenceStyle;
}

export interface NoteStyles {
  footnote: NoteKindStyles;
  endnote: NoteKindStyles;
}

export const DEFAULT_NOTE_TEXT_STYLE: NoteTextStyle = {
  fontFamily: '',
  fontSizePt: 10,
  bold: false,
  italic: false,
  underline: false,
  color: '',
  alignment: 'left',
  lineSpacing: 1,
  spaceBeforePt: 0,
  spaceAfterPt: 0,
  firstLineIndentPt: 0,
};

export const DEFAULT_NOTE_REFERENCE_STYLE: NoteReferenceStyle = {
  fontFamily: '',
  fontSizePt: 0,
  bold: false,
  italic: false,
  underline: false,
  color: '',
  superscript: true,
};

export const DEFAULT_NOTE_STYLES: NoteStyles = {
  footnote: {
    text: { ...DEFAULT_NOTE_TEXT_STYLE },
    reference: { ...DEFAULT_NOTE_REFERENCE_STYLE },
  },
  endnote: {
    text: { ...DEFAULT_NOTE_TEXT_STYLE },
    reference: { ...DEFAULT_NOTE_REFERENCE_STYLE },
  },
};

export const NOTE_STYLE_LIMITS = {
  fontSizePt: { min: 4, max: 72 },
  lineSpacing: { min: 0.5, max: 3 },
  spacePt: { min: 0, max: 72 },
  firstLineIndentPt: { min: -72, max: 72 },
  fontFamilyMaxLength: 100,
} as const;

const COLOR_PATTERN = /^#[0-9a-f]{6}$/i;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
};

const cleanFontFamily = (value: unknown): string =>
  typeof value === 'string'
    ? [...value]
        .filter((char) => (char.codePointAt(0) ?? 0) >= 0x20)
        .join('')
        .trim()
        .slice(0, NOTE_STYLE_LIMITS.fontFamilyMaxLength)
    : '';

const cleanColor = (value: unknown): string =>
  typeof value === 'string' && COLOR_PATTERN.test(value.trim()) ? value.trim().toLowerCase() : '';

const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === 'boolean' ? value : fallback;

export function normalizeNoteTextStyle(value: unknown): NoteTextStyle {
  const v = isRecord(value) ? value : {};
  const d = DEFAULT_NOTE_TEXT_STYLE;
  return {
    fontFamily: cleanFontFamily(v.fontFamily),
    fontSizePt: clamp(
      v.fontSizePt,
      NOTE_STYLE_LIMITS.fontSizePt.min,
      NOTE_STYLE_LIMITS.fontSizePt.max,
      d.fontSizePt,
    ),
    bold: bool(v.bold, d.bold),
    italic: bool(v.italic, d.italic),
    underline: bool(v.underline, d.underline),
    color: cleanColor(v.color),
    alignment: NOTE_STYLE_ALIGNMENTS.includes(v.alignment as NoteStyleAlignment)
      ? (v.alignment as NoteStyleAlignment)
      : d.alignment,
    lineSpacing: clamp(
      v.lineSpacing,
      NOTE_STYLE_LIMITS.lineSpacing.min,
      NOTE_STYLE_LIMITS.lineSpacing.max,
      d.lineSpacing,
    ),
    spaceBeforePt: clamp(
      v.spaceBeforePt,
      NOTE_STYLE_LIMITS.spacePt.min,
      NOTE_STYLE_LIMITS.spacePt.max,
      d.spaceBeforePt,
    ),
    spaceAfterPt: clamp(
      v.spaceAfterPt,
      NOTE_STYLE_LIMITS.spacePt.min,
      NOTE_STYLE_LIMITS.spacePt.max,
      d.spaceAfterPt,
    ),
    firstLineIndentPt: clamp(
      v.firstLineIndentPt,
      NOTE_STYLE_LIMITS.firstLineIndentPt.min,
      NOTE_STYLE_LIMITS.firstLineIndentPt.max,
      d.firstLineIndentPt,
    ),
  };
}

export function normalizeNoteReferenceStyle(value: unknown): NoteReferenceStyle {
  const v = isRecord(value) ? value : {};
  const d = DEFAULT_NOTE_REFERENCE_STYLE;
  // 0 (inherit) survives; any positive size clamps into the font range.
  const size =
    typeof v.fontSizePt === 'number' && Number.isFinite(v.fontSizePt) && v.fontSizePt > 0
      ? clamp(v.fontSizePt, NOTE_STYLE_LIMITS.fontSizePt.min, NOTE_STYLE_LIMITS.fontSizePt.max, 0)
      : 0;
  return {
    fontFamily: cleanFontFamily(v.fontFamily),
    fontSizePt: size,
    bold: bool(v.bold, d.bold),
    italic: bool(v.italic, d.italic),
    underline: bool(v.underline, d.underline),
    color: cleanColor(v.color),
    superscript: bool(v.superscript, d.superscript),
  };
}

export function normalizeNoteStyles(value: unknown): NoteStyles {
  const v = isRecord(value) ? value : {};
  const kind = (raw: unknown): NoteKindStyles => {
    const k = isRecord(raw) ? raw : {};
    return {
      text: normalizeNoteTextStyle(k.text),
      reference: normalizeNoteReferenceStyle(k.reference),
    };
  };
  return { footnote: kind(v.footnote), endnote: kind(v.endnote) };
}

/** True when a style differs from the Word default (dialog "modified"). */
export function isNoteStyleCustomized(
  styles: NoteStyles,
  kind: NoteKind,
  role: NoteStyleRole,
): boolean {
  return JSON.stringify(styles[kind][role]) !== JSON.stringify(DEFAULT_NOTE_STYLES[kind][role]);
}

export type NoteStyleEditResult = { ok: true; styles: NoteStyles } | { ok: false; refusal: string };

const TEXT_FIELDS = new Set(Object.keys(DEFAULT_NOTE_TEXT_STYLE));
const REFERENCE_FIELDS = new Set(Object.keys(DEFAULT_NOTE_REFERENCE_STYLE));

const NUMERIC_RANGES: Record<string, { min: number; max: number }> = {
  fontSizePt: NOTE_STYLE_LIMITS.fontSizePt,
  lineSpacing: NOTE_STYLE_LIMITS.lineSpacing,
  spaceBeforePt: NOTE_STYLE_LIMITS.spacePt,
  spaceAfterPt: NOTE_STYLE_LIMITS.spacePt,
  firstLineIndentPt: NOTE_STYLE_LIMITS.firstLineIndentPt,
};

function validateField(role: NoteStyleRole, field: string, value: unknown): string | null {
  const allowed = role === 'text' ? TEXT_FIELDS : REFERENCE_FIELDS;
  if (!allowed.has(field)) return `unknown ${role} style field: ${field}`;
  if (field === 'fontFamily')
    return typeof value === 'string' ? null : 'fontFamily must be a string';
  if (field === 'color')
    return value === '' || (typeof value === 'string' && COLOR_PATTERN.test(value))
      ? null
      : 'color must be #rrggbb or empty (automatic)';
  if (['bold', 'italic', 'underline', 'superscript'].includes(field))
    return typeof value === 'boolean' ? null : `${field} must be a boolean`;
  if (field === 'alignment')
    return NOTE_STYLE_ALIGNMENTS.includes(value as NoteStyleAlignment)
      ? null
      : `alignment must be one of ${NOTE_STYLE_ALIGNMENTS.join(', ')}`;
  const range = NUMERIC_RANGES[field];
  if (!range) return null;
  if (typeof value !== 'number' || !Number.isFinite(value))
    return `${field} must be a finite number`;
  // A reference size of 0 is inherit, not an out-of-range size.
  if (role === 'reference' && field === 'fontSizePt' && value === 0) return null;
  return value < range.min || value > range.max
    ? `${field} must be between ${range.min} and ${range.max}`
    : null;
}

function validatePatch(role: NoteStyleRole, patch: Record<string, unknown>): string | null {
  for (const [field, value] of Object.entries(patch)) {
    const refusal = validateField(role, field, value);
    if (refusal) return refusal;
  }
  return null;
}

/**
 * Strict dialog edit: the patch is validated whole and either applied
 * whole or refused by name; the input styles are never mutated and the
 * other kind/role is untouched.
 */
export function applyNoteStyleEdit(
  styles: NoteStyles,
  kind: NoteKind,
  role: NoteStyleRole,
  patch: unknown,
): NoteStyleEditResult {
  if (!isRecord(patch)) return { ok: false, refusal: 'style edit must be an object' };
  const refusal = validatePatch(role, patch);
  if (refusal) return { ok: false, refusal };
  const next = normalizeNoteStyles(styles);
  if (role === 'text') {
    next[kind].text = normalizeNoteTextStyle({ ...next[kind].text, ...patch });
  } else {
    next[kind].reference = normalizeNoteReferenceStyle({ ...next[kind].reference, ...patch });
  }
  return { ok: true, styles: next };
}

/** Reset one style (or, with no kind/role, all four) to the Word default. */
export function resetNoteStyles(
  styles: NoteStyles,
  kind?: NoteKind,
  role?: NoteStyleRole,
): NoteStyles {
  const next = normalizeNoteStyles(styles);
  const kinds: NoteKind[] = kind ? [kind] : ['footnote', 'endnote'];
  const roles: NoteStyleRole[] = role ? [role] : ['text', 'reference'];
  for (const k of kinds) {
    for (const r of roles) {
      if (r === 'text') next[k].text = { ...DEFAULT_NOTE_TEXT_STYLE };
      else next[k].reference = { ...DEFAULT_NOTE_REFERENCE_STYLE };
    }
  }
  return next;
}

/**
 * Effective formatting for one note: the kind's styles with direct
 * per-note overrides (character formatting applied to a single mark or
 * note body) winning over the style, as in Word.
 */
export function resolveNoteStyles(
  styles: NoteStyles,
  kind: NoteKind,
  overrides?: { text?: unknown; reference?: unknown },
): NoteKindStyles {
  const base = normalizeNoteStyles(styles)[kind];
  return {
    text: isRecord(overrides?.text)
      ? normalizeNoteTextStyle({ ...base.text, ...overrides.text })
      : base.text,
    reference: isRecord(overrides?.reference)
      ? normalizeNoteReferenceStyle({ ...base.reference, ...overrides.reference })
      : base.reference,
  };
}

export interface StyledNoteEntry extends NoteEntry {
  textStyle: NoteTextStyle;
  referenceStyle: NoteReferenceStyle;
}

/** Attach each collected note's resolved styles for rendering/export. */
export function styleNoteEntries(
  notes: NoteEntry[],
  styles: NoteStyles,
  overridesById?: Record<string, { text?: unknown; reference?: unknown }>,
): StyledNoteEntry[] {
  const normalized = normalizeNoteStyles(styles);
  return notes.map((note) => {
    const resolved = resolveNoteStyles(normalized, note.kind, overridesById?.[note.id]);
    return { ...note, textStyle: resolved.text, referenceStyle: resolved.reference };
  });
}

/** CSS projection for the editor/notes pane. Empty fields are omitted. */
export function noteTextStyleToCss(style: NoteTextStyle): Record<string, string> {
  const s = normalizeNoteTextStyle(style);
  const css: Record<string, string> = {
    fontSize: `${s.fontSizePt}pt`,
    textAlign: s.alignment,
    lineHeight: String(s.lineSpacing),
    marginTop: `${s.spaceBeforePt}pt`,
    marginBottom: `${s.spaceAfterPt}pt`,
    textIndent: `${s.firstLineIndentPt}pt`,
  };
  if (s.fontFamily) css.fontFamily = s.fontFamily;
  if (s.bold) css.fontWeight = 'bold';
  if (s.italic) css.fontStyle = 'italic';
  if (s.underline) css.textDecoration = 'underline';
  if (s.color) css.color = s.color;
  return css;
}

export function noteReferenceStyleToCss(style: NoteReferenceStyle): Record<string, string> {
  const s = normalizeNoteReferenceStyle(style);
  const css: Record<string, string> = {};
  if (s.fontFamily) css.fontFamily = s.fontFamily;
  if (s.fontSizePt > 0) css.fontSize = `${s.fontSizePt}pt`;
  if (s.bold) css.fontWeight = 'bold';
  if (s.italic) css.fontStyle = 'italic';
  if (s.underline) css.textDecoration = 'underline';
  if (s.color) css.color = s.color;
  if (s.superscript) css.verticalAlign = 'super';
  return css;
}

/* ------------------------------------------------------------------ */
/* OOXML style definitions (styles.xml round-trip)                     */
/* ------------------------------------------------------------------ */

export interface OoxmlNoteStyleDef {
  styleId: string;
  name: string;
  type: 'paragraph' | 'character';
  basedOn: string;
  /** Run properties: half-point size, vertAlign, bold/italic/underline, colour, font. */
  rPr: {
    fontFamily?: string;
    sizeHalfPoints?: number;
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    color?: string;
    vertAlign?: 'superscript';
  };
  /** Paragraph properties (text styles only). */
  pPr?: {
    alignment: NoteStyleAlignment;
    lineSpacing: number;
    spaceBeforePt: number;
    spaceAfterPt: number;
    firstLineIndentPt: number;
  };
}

const OOXML_STYLE_IDENTITY: Record<
  NoteKind,
  Record<NoteStyleRole, { styleId: string; name: string }>
> = {
  footnote: {
    text: { styleId: 'FootnoteText', name: 'footnote text' },
    reference: { styleId: 'FootnoteReference', name: 'footnote reference' },
  },
  endnote: {
    text: { styleId: 'EndnoteText', name: 'endnote text' },
    reference: { styleId: 'EndnoteReference', name: 'endnote reference' },
  },
};

export function toOoxmlNoteStyleDefs(styles: NoteStyles): OoxmlNoteStyleDef[] {
  const normalized = normalizeNoteStyles(styles);
  const defs: OoxmlNoteStyleDef[] = [];
  for (const kind of ['footnote', 'endnote'] as const) {
    const text = normalized[kind].text;
    defs.push({
      ...OOXML_STYLE_IDENTITY[kind].text,
      type: 'paragraph',
      basedOn: 'Normal',
      rPr: {
        ...(text.fontFamily ? { fontFamily: text.fontFamily } : {}),
        sizeHalfPoints: Math.round(text.fontSizePt * 2),
        ...(text.bold ? { bold: true } : {}),
        ...(text.italic ? { italic: true } : {}),
        ...(text.underline ? { underline: true } : {}),
        ...(text.color ? { color: text.color.slice(1).toUpperCase() } : {}),
      },
      pPr: {
        alignment: text.alignment,
        lineSpacing: text.lineSpacing,
        spaceBeforePt: text.spaceBeforePt,
        spaceAfterPt: text.spaceAfterPt,
        firstLineIndentPt: text.firstLineIndentPt,
      },
    });
    const reference = normalized[kind].reference;
    defs.push({
      ...OOXML_STYLE_IDENTITY[kind].reference,
      type: 'character',
      basedOn: 'DefaultParagraphFont',
      rPr: {
        ...(reference.fontFamily ? { fontFamily: reference.fontFamily } : {}),
        ...(reference.fontSizePt > 0
          ? { sizeHalfPoints: Math.round(reference.fontSizePt * 2) }
          : {}),
        ...(reference.bold ? { bold: true } : {}),
        ...(reference.italic ? { italic: true } : {}),
        ...(reference.underline ? { underline: true } : {}),
        ...(reference.color ? { color: reference.color.slice(1).toUpperCase() } : {}),
        ...(reference.superscript ? { vertAlign: 'superscript' as const } : {}),
      },
    });
  }
  return defs;
}

/**
 * Inverse of `toOoxmlNoteStyleDefs`. Definitions are matched by styleId
 * (case-insensitive, as Word writes them); unknown styles are ignored
 * and a missing definition leaves that style at the Word default.
 */
export function fromOoxmlNoteStyleDefs(defs: unknown): NoteStyles {
  const styles = normalizeNoteStyles(null);
  if (!Array.isArray(defs)) return styles;
  for (const raw of defs) {
    if (!isRecord(raw) || typeof raw.styleId !== 'string') continue;
    const id = raw.styleId.toLowerCase();
    const rPr = isRecord(raw.rPr) ? raw.rPr : {};
    const pPr = isRecord(raw.pPr) ? raw.pPr : {};
    const sizePt =
      typeof rPr.sizeHalfPoints === 'number' && Number.isFinite(rPr.sizeHalfPoints)
        ? rPr.sizeHalfPoints / 2
        : undefined;
    const color =
      typeof rPr.color === 'string' && /^[0-9a-f]{6}$/i.test(rPr.color)
        ? `#${rPr.color.toLowerCase()}`
        : '';
    for (const kind of ['footnote', 'endnote'] as const) {
      if (id === OOXML_STYLE_IDENTITY[kind].text.styleId.toLowerCase()) {
        styles[kind].text = normalizeNoteTextStyle({
          fontFamily: rPr.fontFamily,
          fontSizePt: sizePt,
          bold: rPr.bold === true,
          italic: rPr.italic === true,
          underline: rPr.underline === true,
          color,
          alignment: pPr.alignment,
          lineSpacing: pPr.lineSpacing,
          spaceBeforePt: pPr.spaceBeforePt,
          spaceAfterPt: pPr.spaceAfterPt,
          firstLineIndentPt: pPr.firstLineIndentPt,
        });
      } else if (id === OOXML_STYLE_IDENTITY[kind].reference.styleId.toLowerCase()) {
        styles[kind].reference = normalizeNoteReferenceStyle({
          fontFamily: rPr.fontFamily,
          fontSizePt: sizePt ?? 0,
          bold: rPr.bold === true,
          italic: rPr.italic === true,
          underline: rPr.underline === true,
          color,
          superscript: rPr.vertAlign === 'superscript',
        });
      }
    }
  }
  return styles;
}

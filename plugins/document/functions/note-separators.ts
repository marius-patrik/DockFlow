import type { NoteKind, NoteOptions } from './references';

/**
 * Footnote/endnote separator editing (Word parity §7): the separator,
 * continuation separator and continuation notice for each note kind.
 *
 * Pure engine. A field that is present but empty is a deliberate
 * deletion (Word lets the user delete the separator line) and is
 * preserved as empty; only a missing/non-string field falls back to
 * the default. That distinction is the point of this module:
 * `normalizeNoteOptions` in references.ts collapses empty back to the
 * default, so separator state lives here and bridges into NoteOptions
 * only for rendering/export consumers.
 *
 * Contract: .agents/notes/requirements/document-references.md.
 */

export const NOTE_SEPARATOR_FIELDS = [
  'separator',
  'continuationSeparator',
  'continuationNotice',
] as const;
export type NoteSeparatorField = (typeof NOTE_SEPARATOR_FIELDS)[number];

export interface NoteSeparators {
  separator: string;
  continuationSeparator: string;
  continuationNotice: string;
}

export const DEFAULT_NOTE_SEPARATORS: NoteSeparators = {
  separator: '─'.repeat(24),
  continuationSeparator: '─'.repeat(36),
  continuationNotice: '(continued)',
};

/** Footnotes and endnotes carry independent separator sets, as in Word. */
export interface NoteSeparatorSets {
  footnote: NoteSeparators;
  endnote: NoteSeparators;
}

export const DEFAULT_NOTE_SEPARATOR_SETS: NoteSeparatorSets = {
  footnote: { ...DEFAULT_NOTE_SEPARATORS },
  endnote: { ...DEFAULT_NOTE_SEPARATORS },
};

export const NOTE_SEPARATOR_MAX_LENGTH = 200;

// Control characters other than tab/newline never survive normalisation.
const isControlChar = (char: string): boolean => {
  const code = char.codePointAt(0) ?? 0;
  return (code < 0x20 && char !== '\t' && char !== '\n') || code === 0x7f;
};
const hasControlChars = (value: string): boolean => [...value].some(isControlChar);

const clean = (value: string): string =>
  [...value]
    .filter((char) => !isControlChar(char))
    .join('')
    .slice(0, NOTE_SEPARATOR_MAX_LENGTH);

/**
 * Junk-tolerant normalisation: unknown keys dropped, missing or
 * non-string fields take the fallback, present strings (including
 * deliberately empty ones) are kept after control-char stripping and
 * the length cap.
 */
export function normalizeNoteSeparators(
  value: unknown,
  fallback: NoteSeparators = DEFAULT_NOTE_SEPARATORS,
): NoteSeparators {
  const v = (value ?? {}) as Record<string, unknown>;
  const field = (name: NoteSeparatorField): string =>
    typeof v[name] === 'string' ? clean(v[name]) : fallback[name];
  return {
    separator: field('separator'),
    continuationSeparator: field('continuationSeparator'),
    continuationNotice: field('continuationNotice'),
  };
}

export function normalizeNoteSeparatorSets(value: unknown): NoteSeparatorSets {
  const v = (value ?? {}) as Record<string, unknown>;
  return {
    footnote: normalizeNoteSeparators(v.footnote),
    endnote: normalizeNoteSeparators(v.endnote),
  };
}

export type NoteSeparatorEdit =
  | { type: 'set'; kind?: NoteKind; field: NoteSeparatorField; value: string }
  | { type: 'reset'; kind?: NoteKind; field: NoteSeparatorField }
  | { type: 'reset-all'; kind?: NoteKind };

export type NoteSeparatorEditResult =
  { ok: true; sets: NoteSeparatorSets; changed: boolean } | { ok: false; error: string };

const isField = (value: unknown): value is NoteSeparatorField =>
  NOTE_SEPARATOR_FIELDS.includes(value as NoteSeparatorField);

/**
 * Apply one separator edit. Invalid edits are named refusals, never
 * silent repairs: overlong values, control characters, a multi-line
 * continuation notice (it renders as one footer line), and unknown
 * fields/kinds from untyped callers.
 */
export function applyNoteSeparatorEdit(
  sets: NoteSeparatorSets,
  edit: NoteSeparatorEdit,
): NoteSeparatorEditResult {
  const kind = edit.kind ?? 'footnote';
  if (kind !== 'footnote' && kind !== 'endnote') {
    return { ok: false, error: `unknown-note-kind:${String(kind)}` };
  }
  const current = sets[kind];
  let next: NoteSeparators;
  if (edit.type === 'reset-all') {
    next = { ...DEFAULT_NOTE_SEPARATORS };
  } else {
    if (!isField(edit.field)) {
      return { ok: false, error: `unknown-separator-field:${String(edit.field)}` };
    }
    if (edit.type === 'reset') {
      next = { ...current, [edit.field]: DEFAULT_NOTE_SEPARATORS[edit.field] };
    } else {
      if (typeof edit.value !== 'string') {
        return { ok: false, error: `separator-value-not-string:${edit.field}` };
      }
      if (edit.value.length > NOTE_SEPARATOR_MAX_LENGTH) {
        return { ok: false, error: `separator-value-too-long:${edit.field}` };
      }
      if (hasControlChars(edit.value)) {
        return { ok: false, error: `separator-value-control-characters:${edit.field}` };
      }
      if (edit.field === 'continuationNotice' && edit.value.includes('\n')) {
        return { ok: false, error: 'continuation-notice-multiline' };
      }
      next = { ...current, [edit.field]: edit.value };
    }
  }
  const changed = NOTE_SEPARATOR_FIELDS.some((field) => next[field] !== current[field]);
  return { ok: true, sets: { ...sets, [kind]: next }, changed };
}

export interface NoteSeparatorBlock {
  role: NoteSeparatorField;
  text: string;
}

export interface NoteSeparatorRenderPlan {
  /** Blocks above the notes area on this page/section. */
  header: NoteSeparatorBlock[];
  /** Blocks below the notes area on this page/section. */
  footer: NoteSeparatorBlock[];
}

/**
 * What to draw around one page/section of notes: the separator above
 * fresh notes, the continuation separator above notes carried over
 * from the previous page, and the continuation notice below notes
 * that carry on to the next page. Deliberately emptied fields draw
 * nothing; a page with no notes and no carry-over draws nothing.
 */
export function noteSeparatorRenderPlan(input: {
  separators: NoteSeparators;
  hasNotes: boolean;
  continuedFromPrevious?: boolean;
  continuesToNext?: boolean;
}): NoteSeparatorRenderPlan {
  const { separators } = input;
  const header: NoteSeparatorBlock[] = [];
  if (input.continuedFromPrevious) {
    if (separators.continuationSeparator) {
      header.push({ role: 'continuationSeparator', text: separators.continuationSeparator });
    }
  } else if (input.hasNotes && separators.separator) {
    header.push({ role: 'separator', text: separators.separator });
  }
  const footer: NoteSeparatorBlock[] =
    input.continuesToNext && separators.continuationNotice
      ? [{ role: 'continuationNotice', text: separators.continuationNotice }]
      : [];
  return { header, footer };
}

/**
 * DOCX stores the three separator texts as special notes
 * (footnotes.xml / endnotes.xml): id -1 separator, id 0 continuation
 * separator, id 1 continuation notice. Serialising always emits all
 * three, empty text included, so a deleted separator round-trips as
 * deleted instead of resurrecting the default on import.
 */
export interface SpecialNoteEntry {
  id: number;
  type: NoteSeparatorField;
  text: string;
}

const SPECIAL_IDS: Record<NoteSeparatorField, number> = {
  separator: -1,
  continuationSeparator: 0,
  continuationNotice: 1,
};

export function toSpecialNoteEntries(separators: NoteSeparators): SpecialNoteEntry[] {
  return NOTE_SEPARATOR_FIELDS.map((field) => ({
    id: SPECIAL_IDS[field],
    type: field,
    text: separators[field],
  }));
}

export function fromSpecialNoteEntries(entries: unknown): {
  separators: NoteSeparators;
  errors: string[];
} {
  const errors: string[] = [];
  const found: Partial<Record<NoteSeparatorField, string>> = {};
  if (!Array.isArray(entries)) {
    return { separators: { ...DEFAULT_NOTE_SEPARATORS }, errors: ['special-entries-not-array'] };
  }
  for (const entry of entries) {
    const e = (entry ?? {}) as Record<string, unknown>;
    if (!isField(e.type) || typeof e.text !== 'string') {
      errors.push('malformed-special-entry');
      continue;
    }
    if (found[e.type] !== undefined) {
      errors.push(`duplicate-special-entry:${e.type}`);
      continue;
    }
    found[e.type] = clean(e.text);
  }
  return { separators: normalizeNoteSeparators(found), errors };
}

/** Bridge: read separator state out of a NoteOptions-shaped value. */
export function separatorsFromNoteOptions(options: Partial<NoteOptions>): NoteSeparators {
  return normalizeNoteSeparators(options);
}

/** Bridge: stamp separator state onto NoteOptions for render/export. */
export function noteOptionsWithSeparators(
  options: NoteOptions,
  separators: NoteSeparators,
): NoteOptions {
  return {
    ...options,
    separator: separators.separator,
    continuationSeparator: separators.continuationSeparator,
    continuationNotice: separators.continuationNotice,
  };
}

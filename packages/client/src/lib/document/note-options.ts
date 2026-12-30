import {
  NOTE_FORMATS,
  type NoteFormat,
  type NoteKind,
  type NoteOptions,
  noteMark,
} from './references';

/**
 * Footnote/endnote options (Word parity §7): location, layout columns,
 * number format, start-at and numbering restart, per note kind.
 *
 * Pure engine. `NoteOptions` in references.ts is the legacy combined
 * shape (one location/format/restart for both kinds, separators mixed
 * in); Word keeps footnote and endnote options independent and only
 * offers each kind its own locations and restart modes, so the
 * per-kind model lives here and bridges to `NoteOptions` for existing
 * consumers. Separator text is note-separators.ts, styles are
 * note-styles.ts; this module owns placement and numbering only.
 *
 * Contract: .agents/notes/requirements/document-references.md.
 */

export const FOOTNOTE_LOCATIONS = ['page-bottom', 'below-text'] as const;
export const ENDNOTE_LOCATIONS = ['end-of-section', 'end-of-document'] as const;
export type FootnoteLocation = (typeof FOOTNOTE_LOCATIONS)[number];
export type EndnoteLocation = (typeof ENDNOTE_LOCATIONS)[number];
export type NoteLocation = FootnoteLocation | EndnoteLocation;

export const NOTE_LOCATIONS_BY_KIND: Record<NoteKind, readonly NoteLocation[]> = {
  footnote: FOOTNOTE_LOCATIONS,
  endnote: ENDNOTE_LOCATIONS,
};

/** Word offers restart-each-page for footnotes only. */
export const NOTE_RESTARTS = ['continuous', 'each-section', 'each-page'] as const;
export type NoteRestart = (typeof NOTE_RESTARTS)[number];
export const NOTE_RESTARTS_BY_KIND: Record<NoteKind, readonly NoteRestart[]> = {
  footnote: NOTE_RESTARTS,
  endnote: ['continuous', 'each-section'],
};

/** Footnote layout columns: a fixed count, or follow the section. */
export const NOTE_COLUMN_CHOICES = [1, 2, 3, 4, 'match-section'] as const;
export type NoteColumns = (typeof NOTE_COLUMN_CHOICES)[number];

export const NOTE_START_AT_MIN = 0;
export const NOTE_START_AT_MAX = 9999;

export interface NoteKindOptions {
  kind: NoteKind;
  location: NoteLocation;
  columns: NoteColumns;
  format: NoteFormat;
  startAt: number;
  restart: NoteRestart;
}

/** Word defaults: footnotes decimal at page bottom, endnotes i, ii, … */
export const DEFAULT_NOTE_KIND_OPTIONS: Record<NoteKind, NoteKindOptions> = {
  footnote: {
    kind: 'footnote',
    location: 'page-bottom',
    columns: 1,
    format: 'decimal',
    startAt: 1,
    restart: 'continuous',
  },
  endnote: {
    kind: 'endnote',
    location: 'end-of-document',
    columns: 1,
    format: 'roman-lower',
    startAt: 1,
    restart: 'continuous',
  },
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isColumns = (value: unknown): value is NoteColumns =>
  (NOTE_COLUMN_CHOICES as readonly unknown[]).includes(value);

const isStartAt = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= NOTE_START_AT_MIN &&
  value <= NOTE_START_AT_MAX;

/**
 * Named issues for present-but-invalid fields. Missing fields are not
 * issues (defaults apply); a location or restart Word does not offer
 * for the kind is named, never silently reinterpreted.
 */
export function noteKindOptionsIssues(value: unknown, kind: NoteKind): string[] {
  if (!isRecord(value)) return value == null ? [] : ['options-not-an-object'];
  const issues: string[] = [];
  if (value.kind !== undefined && value.kind !== kind) issues.push(`kind-mismatch:${kind}`);
  if (
    value.location !== undefined &&
    !(NOTE_LOCATIONS_BY_KIND[kind] as readonly unknown[]).includes(value.location)
  ) {
    issues.push(`location-not-for-${kind}:${String(value.location)}`);
  }
  if (value.columns !== undefined && !isColumns(value.columns)) {
    issues.push(`columns-invalid:${String(value.columns)}`);
  }
  if (value.format !== undefined && !(NOTE_FORMATS as readonly unknown[]).includes(value.format)) {
    issues.push(`format-unknown:${String(value.format)}`);
  }
  if (value.startAt !== undefined && !isStartAt(value.startAt)) {
    issues.push(`start-at-out-of-range:${String(value.startAt)}`);
  }
  if (
    value.restart !== undefined &&
    !(NOTE_RESTARTS_BY_KIND[kind] as readonly unknown[]).includes(value.restart)
  ) {
    issues.push(`restart-not-for-${kind}:${String(value.restart)}`);
  }
  return issues;
}

/** Junk-tolerant normalisation: invalid fields take the kind default. */
export function normalizeNoteKindOptions(value: unknown, kind: NoteKind): NoteKindOptions {
  const fallback = DEFAULT_NOTE_KIND_OPTIONS[kind];
  if (!isRecord(value)) return { ...fallback };
  return {
    kind,
    location: (NOTE_LOCATIONS_BY_KIND[kind] as readonly unknown[]).includes(value.location)
      ? (value.location as NoteLocation)
      : fallback.location,
    columns: isColumns(value.columns) ? value.columns : fallback.columns,
    format: (NOTE_FORMATS as readonly unknown[]).includes(value.format)
      ? (value.format as NoteFormat)
      : fallback.format,
    startAt: isStartAt(value.startAt) ? value.startAt : fallback.startAt,
    restart: (NOTE_RESTARTS_BY_KIND[kind] as readonly unknown[]).includes(value.restart)
      ? (value.restart as NoteRestart)
      : fallback.restart,
  };
}

export interface NoteOptionsEdit {
  location?: NoteLocation;
  columns?: NoteColumns;
  format?: NoteFormat;
  startAt?: number;
  restart?: NoteRestart;
  /** Word's "Apply changes to": the whole document or this section. */
  scope?: 'whole-document' | 'this-section';
}

export type NoteOptionsEditResult =
  | { ok: true; options: NoteKindOptions; scope: 'whole-document' | 'this-section' }
  | { ok: false; refusal: string };

/**
 * Apply a dialog edit strictly: a value Word would not offer for the
 * kind is refused by name instead of coerced, so a dead or wrong-kind
 * control can never write state the model cannot represent.
 */
export function applyNoteOptionsEdit(
  current: NoteKindOptions,
  edit: NoteOptionsEdit,
): NoteOptionsEditResult {
  const issues = noteKindOptionsIssues(edit, current.kind);
  if (
    edit.scope !== undefined &&
    edit.scope !== 'whole-document' &&
    edit.scope !== 'this-section'
  ) {
    issues.push(`scope-unknown:${String(edit.scope)}`);
  }
  if (issues.length > 0) return { ok: false, refusal: issues.join(', ') };
  return {
    ok: true,
    options: normalizeNoteKindOptions({ ...current, ...edit }, current.kind),
    scope: edit.scope ?? 'whole-document',
  };
}

/* ------------------------------------------------------------------ */
/* Numbering assignment                                                */
/* ------------------------------------------------------------------ */

export interface NoteNumberingInput {
  id: string;
  kind: NoteKind;
  /** Custom-mark notes are excluded from automatic numbering in Word. */
  customMark?: string;
  /** Physical page / section index, when pagination/section data exists. */
  page?: number;
  section?: number;
}

export interface NoteNumberingEntry {
  id: string;
  kind: NoteKind;
  /** Automatic number, or null for a custom-mark note. */
  number: number | null;
  mark: string;
}

export interface NoteNumberingResult {
  entries: NoteNumberingEntry[];
  issues: string[];
}

/**
 * Assign numbers and marks in document order. Restart modes reset the
 * counter to startAt when the page/section changes between numbered
 * notes of the kind; a restart mode without the matching boundary
 * data is named as an issue and numbering continues unreset rather
 * than guessing a boundary.
 */
export function assignNoteMarks(
  notes: readonly NoteNumberingInput[],
  optionsByKind: Record<NoteKind, NoteKindOptions>,
): NoteNumberingResult {
  const issues: string[] = [];
  const state: Record<NoteKind, { next: number; segment: number | null; started: boolean }> = {
    footnote: { next: optionsByKind.footnote.startAt, segment: null, started: false },
    endnote: { next: optionsByKind.endnote.startAt, segment: null, started: false },
  };
  const entries = notes.map((note) => {
    const options = optionsByKind[note.kind];
    if (note.customMark) {
      return { id: note.id, kind: note.kind, number: null, mark: note.customMark };
    }
    const kindState = state[note.kind];
    if (options.restart !== 'continuous') {
      const segment = options.restart === 'each-page' ? note.page : note.section;
      if (segment === undefined) {
        const issue = `restart-${options.restart}-without-boundary:${note.id}`;
        if (!issues.includes(issue)) issues.push(issue);
      } else if (kindState.started && segment !== kindState.segment) {
        kindState.next = options.startAt;
      }
      if (segment !== undefined) kindState.segment = segment;
    }
    const number = kindState.next;
    kindState.next += 1;
    kindState.started = true;
    const mark =
      options.format === 'decimal'
        ? String(number)
        : noteMark(Math.max(0, number - 1), options.format);
    return { id: note.id, kind: note.kind, number, mark };
  });
  return { entries, issues };
}

/* ------------------------------------------------------------------ */
/* Bridge to the legacy combined NoteOptions                           */
/* ------------------------------------------------------------------ */

export function noteKindOptionsFromNoteOptions(
  options: NoteOptions,
  kind: NoteKind,
): { options: NoteKindOptions; issues: string[] } {
  const candidate = {
    location: options.location,
    columns: options.columns,
    format: options.format,
    startAt: options.startAt,
    restart: options.restart,
  };
  return {
    options: normalizeNoteKindOptions(candidate, kind),
    issues: noteKindOptionsIssues(candidate, kind),
  };
}

/**
 * Merge per-kind options back into the combined shape, keeping the
 * separator fields from `base`. `match-section` columns resolve
 * against the section column count and are named as a loss, because
 * the combined shape stores a fixed count only.
 */
export function noteOptionsFromKindOptions(
  kindOptions: NoteKindOptions,
  base: NoteOptions,
  sectionColumns = 1,
): { options: NoteOptions; losses: string[] } {
  const losses: string[] = [];
  let columns: number;
  if (kindOptions.columns === 'match-section') {
    columns = Math.min(4, Math.max(1, Math.round(sectionColumns) || 1));
    losses.push('columns-match-section-resolved');
  } else {
    columns = kindOptions.columns;
  }
  return {
    options: {
      ...base,
      location: kindOptions.location,
      columns,
      format: kindOptions.format,
      startAt: kindOptions.startAt,
      restart: kindOptions.restart,
    },
    losses,
  };
}

/* ------------------------------------------------------------------ */
/* OOXML sectPr footnotePr/endnotePr round-trip                        */
/* ------------------------------------------------------------------ */

const OOXML_POS: Record<NoteLocation, string> = {
  'page-bottom': 'pageBottom',
  'below-text': 'beneathText',
  'end-of-section': 'sectEnd',
  'end-of-document': 'docEnd',
};
const OOXML_NUM_FMT: Record<NoteFormat, string> = {
  decimal: 'decimal',
  'roman-lower': 'lowerRoman',
  'roman-upper': 'upperRoman',
  letter: 'lowerLetter',
  symbol: 'chicago',
};
const OOXML_RESTART: Record<NoteRestart, string> = {
  continuous: 'continuous',
  'each-section': 'eachSect',
  'each-page': 'eachPage',
};

export interface NotePrXmlResult {
  xml: string;
  /** Model state OOXML footnotePr/endnotePr cannot carry, by name. */
  losses: string[];
}

/**
 * Serialise as a sectPr footnotePr/endnotePr element. Layout columns
 * have no footnotePr representation in OOXML, so any column choice
 * other than the single-column default is a named loss, not a silent
 * drop.
 */
export function serializeNotePrXml(options: NoteKindOptions): NotePrXmlResult {
  const tag = options.kind === 'footnote' ? 'w:footnotePr' : 'w:endnotePr';
  const losses = options.columns === 1 ? [] : ['columns-not-in-note-pr'];
  const xml =
    `<${tag}>` +
    `<w:pos w:val="${OOXML_POS[options.location]}"/>` +
    `<w:numFmt w:val="${OOXML_NUM_FMT[options.format]}"/>` +
    `<w:numStart w:val="${options.startAt}"/>` +
    `<w:numRestart w:val="${OOXML_RESTART[options.restart]}"/>` +
    `</${tag}>`;
  return { xml, losses };
}

export interface NotePrParseResult {
  options: NoteKindOptions;
  issues: string[];
}

const attrVal = (xml: string, element: string): string | null => {
  const match = new RegExp(`<w:${element}\\b[^>]*\\bw:val="([^"]*)"`).exec(xml);
  return match?.[1] ?? null;
};

const invert = <K extends string>(table: Record<K, string>): Map<string, K> =>
  new Map((Object.entries(table) as Array<[K, string]>).map(([key, value]) => [value, key]));

/**
 * Parse a footnotePr/endnotePr element. Unknown child elements,
 * unknown enumeration values and a wrapper for the other kind are
 * named issues; recognised fields still parse.
 */
export function parseNotePrXml(xml: unknown, kind: NoteKind): NotePrParseResult {
  const fallback = DEFAULT_NOTE_KIND_OPTIONS[kind];
  if (typeof xml !== 'string' || !xml.trim()) {
    return { options: { ...fallback }, issues: ['note-pr-empty'] };
  }
  const issues: string[] = [];
  const wrapper = /<w:(footnotePr|endnotePr)\b/.exec(xml)?.[1];
  const expected = kind === 'footnote' ? 'footnotePr' : 'endnotePr';
  if (!wrapper) issues.push('note-pr-wrapper-missing');
  else if (wrapper !== expected) issues.push(`note-pr-kind-mismatch:${wrapper}`);

  for (const match of xml.matchAll(/<w:([A-Za-z]+)\b/g)) {
    const element = match[1] ?? '';
    if (!['footnotePr', 'endnotePr', 'pos', 'numFmt', 'numStart', 'numRestart'].includes(element)) {
      issues.push(`note-pr-element-unknown:${element}`);
    }
  }

  const candidate: Record<string, unknown> = {};
  const pos = attrVal(xml, 'pos');
  if (pos !== null) {
    const location = invert(OOXML_POS).get(pos);
    if (location) candidate.location = location;
    else issues.push(`pos-unknown:${pos}`);
  }
  const numFmt = attrVal(xml, 'numFmt');
  if (numFmt !== null) {
    if (numFmt === 'upperLetter') {
      candidate.format = 'letter';
      issues.push('num-fmt-upper-letter-approximated');
    } else {
      const format = invert(OOXML_NUM_FMT).get(numFmt);
      if (format) candidate.format = format;
      else issues.push(`num-fmt-unknown:${numFmt}`);
    }
  }
  const numStart = attrVal(xml, 'numStart');
  if (numStart !== null) {
    const parsed = Number(numStart);
    if (Number.isInteger(parsed)) candidate.startAt = parsed;
    else issues.push(`num-start-invalid:${numStart}`);
  }
  const numRestart = attrVal(xml, 'numRestart');
  if (numRestart !== null) {
    const restart = invert(OOXML_RESTART).get(numRestart);
    if (restart) candidate.restart = restart;
    else issues.push(`num-restart-unknown:${numRestart}`);
  }
  issues.push(...noteKindOptionsIssues(candidate, kind));
  return { options: normalizeNoteKindOptions(candidate, kind), issues };
}

import type { TiptapNode } from '@dockflow/lib/document-types';
import { documentNodeText } from './links';
import { normalizeTocOptions, slugify, type TocOptions, walkNodes } from './references';

/**
 * TOC/TC field engine (Word parity §7 Table of Contents): parse and
 * serialise the Word field instructions carried by `w:instrText` /
 * `w:fldSimple/@w:instr` in a .docx package, and collect entries under
 * them. This is the "TOC options" clause: styles mapped to levels
 * (`\t "Heading 1,1,Custom,2"`), outline levels (`\o "1-3"`, `\u`
 * paragraph outline levels) and table entry fields (`\f`/`\l` on TOC,
 * `TC "text" \f id \l level \n` marks).
 *
 * TOC switches (Word field reference): `\o` heading/outline level
 * range, `\t` style→level pairs, `\u` use paragraph outline levels,
 * `\f [id]` collect TC fields (optionally one identifier), `\l` TC
 * level range, `\h` hyperlinks, `\n [range]` omit page numbers,
 * `\p "sep"` entry/page separator, `\b bookmark` collect only inside
 * that bookmark, `\c "label"` table of figures for a caption label,
 * `\a id` caption identifier, `\s id` chapter sequence, `\d "sep"`
 * sequence separator, `\w`/`\x` preserve tabs/newlines, `\z` hide
 * leader + page numbers in web layout. Unknown, duplicate or malformed
 * switches are named issues and refuse (`field: null`) rather than
 * silently dropping data on save — same contract as `xe-field.ts`.
 *
 * The editor `TocOptions`/`tocEntryMark` shapes are narrower, so both
 * conversion directions name their losses. Contract:
 * .agents/requirements/document-references.md.
 */

export interface LevelRange {
  from: number;
  to: number;
}

export interface TocStyleLevel {
  style: string;
  level: number;
}

export interface TocField {
  /** `\o` — heading levels collected; null when absent. */
  outlineLevels: LevelRange | null;
  /** `\t` — paragraph styles mapped to TOC levels. */
  styleLevels: TocStyleLevel[];
  /** `\u` — collect by paragraph outline level. */
  useOutlineLevels: boolean;
  /** `\f` present — collect TC table-entry fields. */
  useTcFields: boolean;
  /** `\f "id"` — only TC fields with this identifier; '' = all. */
  tcIdentifier: string;
  /** `\l` — TC levels collected; null = all levels. */
  tcLevels: LevelRange | null;
  /** `\h` — entries are hyperlinks. */
  hyperlinks: boolean;
  /** `\n` — omit page numbers: 'all', a level range, or null. */
  omitPageLevels: LevelRange | 'all' | null;
  /** `\p` — separator between entry and page number; '' when absent. */
  separator: string;
  /** `\b` — collect only inside this bookmark; '' when absent. */
  bookmark: string;
  /** `\c` — caption label for a table of figures; '' when absent. */
  captionLabel: string;
  /** `\a` — caption identifier; '' when absent. */
  captionIdentifier: string;
  /** `\s` — chapter-number sequence identifier; '' when absent. */
  sequenceIdentifier: string;
  /** `\d` — chapter/page sequence separator; '' when absent. */
  sequenceSeparator: string;
  /** `\w` — preserve tab entries. */
  preserveTabs: boolean;
  /** `\x` — preserve newline entries. */
  preserveNewlines: boolean;
  /** `\z` — hide tab leader and page numbers in web layout. */
  hideInWebLayout: boolean;
}

export interface TcField {
  text: string;
  /** `\f` — entry-type identifier; '' when absent. */
  identifier: string;
  /** `\l` — TOC level 1–9 (Word default 1). */
  level: number;
  /** `\n` — omit the page number for this entry. */
  omitPageNumber: boolean;
}

export interface TocParseResult {
  field: TocField | null;
  issues: string[];
}

export interface TcParseResult {
  field: TcField | null;
  issues: string[];
}

const MAX = 500;
const str = (value: unknown, max = MAX): string =>
  typeof value === 'string' ? value.slice(0, max) : '';
const clampLevel = (value: unknown, fallback: number): number => {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.min(9, Math.max(1, Math.round(n))) : fallback;
};

function normalizeRange(value: unknown): LevelRange | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const from = clampLevel(v.from, 1);
  const to = clampLevel(v.to, from);
  return from <= to ? { from, to } : { from: to, to: from };
}

/** Junk-tolerant normaliser: trims, caps, clamps, dedupes style names. */
export function normalizeTocField(value: unknown): TocField {
  const v = (value ?? {}) as Record<string, unknown>;
  const seen = new Set<string>();
  const styleLevels: TocStyleLevel[] = [];
  for (const item of Array.isArray(v.styleLevels) ? v.styleLevels : []) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    const style = str(entry.style, 255).trim();
    if (!style || seen.has(style.toLowerCase())) continue;
    seen.add(style.toLowerCase());
    styleLevels.push({ style, level: clampLevel(entry.level, 1) });
    if (styleLevels.length >= 64) break;
  }
  return {
    outlineLevels: normalizeRange(v.outlineLevels),
    styleLevels,
    useOutlineLevels: v.useOutlineLevels === true,
    useTcFields: v.useTcFields === true,
    tcIdentifier: str(v.tcIdentifier, 64).trim(),
    tcLevels: normalizeRange(v.tcLevels),
    hyperlinks: v.hyperlinks === true,
    omitPageLevels: v.omitPageLevels === 'all' ? 'all' : normalizeRange(v.omitPageLevels),
    separator: str(v.separator, 64),
    bookmark: str(v.bookmark, 255).trim(),
    captionLabel: str(v.captionLabel, 255).trim(),
    captionIdentifier: str(v.captionIdentifier, 64).trim(),
    sequenceIdentifier: str(v.sequenceIdentifier, 64).trim(),
    sequenceSeparator: str(v.sequenceSeparator, 64),
    preserveTabs: v.preserveTabs === true,
    preserveNewlines: v.preserveNewlines === true,
    hideInWebLayout: v.hideInWebLayout === true,
  };
}

export function normalizeTcField(value: unknown): TcField {
  const v = (value ?? {}) as Record<string, unknown>;
  return {
    text: str(v.text).trim(),
    identifier: str(v.identifier, 64).trim(),
    level: clampLevel(v.level, 1),
    omitPageNumber: v.omitPageNumber === true,
  };
}

const quote = (text: string): string => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
const formatRange = (range: LevelRange): string =>
  range.from === range.to ? String(range.from) : `${range.from}-${range.to}`;

/**
 * Canonical serialisation, switches in Word-dialog order:
 * `\o \t \u \f \l \h \n \p \b \c \a \s \d \w \x \z`.
 * A bare `TOC` (no source switch) is valid Word and collects
 * heading levels 1–3 by default; see `collectTocFieldEntries`.
 */
export function serializeTocField(value: unknown): string {
  const field = normalizeTocField(value);
  const parts = ['TOC'];
  if (field.outlineLevels) parts.push('\\o', quote(formatRange(field.outlineLevels)));
  if (field.styleLevels.length > 0) {
    parts.push(
      '\\t',
      quote(field.styleLevels.map((entry) => `${entry.style},${entry.level}`).join(',')),
    );
  }
  if (field.useOutlineLevels) parts.push('\\u');
  if (field.useTcFields) {
    parts.push('\\f');
    if (field.tcIdentifier) parts.push(quote(field.tcIdentifier));
  }
  if (field.tcLevels) parts.push('\\l', quote(formatRange(field.tcLevels)));
  if (field.hyperlinks) parts.push('\\h');
  if (field.omitPageLevels === 'all') parts.push('\\n');
  else if (field.omitPageLevels) parts.push('\\n', quote(formatRange(field.omitPageLevels)));
  if (field.separator) parts.push('\\p', quote(field.separator));
  if (field.bookmark) parts.push('\\b', field.bookmark);
  if (field.captionLabel) parts.push('\\c', quote(field.captionLabel));
  if (field.captionIdentifier) parts.push('\\a', quote(field.captionIdentifier));
  if (field.sequenceIdentifier) parts.push('\\s', field.sequenceIdentifier);
  if (field.sequenceSeparator) parts.push('\\d', quote(field.sequenceSeparator));
  if (field.preserveTabs) parts.push('\\w');
  if (field.preserveNewlines) parts.push('\\x');
  if (field.hideInWebLayout) parts.push('\\z');
  return parts.join(' ');
}

/** Canonical `TC "text" \f id \l level \n`; '' when text is empty. */
export function serializeTcField(value: unknown): string {
  const field = normalizeTcField(value);
  if (!field.text) return '';
  const parts = ['TC', quote(field.text)];
  if (field.identifier) parts.push('\\f', quote(field.identifier));
  if (field.level !== 1) parts.push('\\l', String(field.level));
  if (field.omitPageNumber) parts.push('\\n');
  return parts.join(' ');
}

/** Named representability problems; empty means serialize→parse is exact. */
export function tocFieldIssues(value: unknown): string[] {
  const field = normalizeTocField(value);
  const issues: string[] = [];
  for (const entry of field.styleLevels) {
    if (entry.style.includes(',')) {
      issues.push(`style name contains ',' separator: ${entry.style}`);
    }
  }
  for (const [name, token] of [
    ['bookmark', field.bookmark],
    ['sequence identifier', field.sequenceIdentifier],
  ] as const) {
    if (token && /\s/.test(token)) issues.push(`${name} contains whitespace: ${token}`);
  }
  if (field.tcLevels && !field.useTcFields) {
    issues.push('\\l TC levels without \\f table-entry fields');
  }
  if (field.tcIdentifier && !field.useTcFields) {
    issues.push('TC identifier without \\f table-entry fields');
  }
  if (field.sequenceSeparator && !field.sequenceIdentifier) {
    issues.push('\\d sequence separator without \\s sequence identifier');
  }
  return issues;
}

interface Token {
  kind: 'word' | 'quoted' | 'switch';
  text: string;
}

function tokenize(instruction: string, issues: string[]): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < instruction.length) {
    const ch = instruction[i] as string;
    if (/\s/.test(ch)) {
      i += 1;
    } else if (ch === '"') {
      let text = '';
      i += 1;
      let closed = false;
      while (i < instruction.length) {
        const c = instruction[i] as string;
        if (c === '\\' && i + 1 < instruction.length) {
          text += instruction[i + 1];
          i += 2;
        } else if (c === '"') {
          closed = true;
          i += 1;
          break;
        } else {
          text += c;
          i += 1;
        }
      }
      if (!closed) issues.push('unterminated quoted argument');
      tokens.push({ kind: 'quoted', text });
    } else if (ch === '\\' && /[a-zA-Z]/.test(instruction[i + 1] ?? '')) {
      tokens.push({ kind: 'switch', text: (instruction[i + 1] as string).toLowerCase() });
      i += 2;
    } else {
      let text = '';
      while (i < instruction.length && !/\s/.test(instruction[i] as string)) {
        text += instruction[i];
        i += 1;
      }
      tokens.push({ kind: 'word', text });
    }
  }
  return tokens;
}

function parseRange(text: string, label: string, issues: string[]): LevelRange | null {
  const match = /^([1-9])(?:-([1-9]))?$/.exec(text.trim());
  if (!match) {
    issues.push(`${label} expects a level range 1-9, got: ${text}`);
    return null;
  }
  const from = Number(match[1]);
  const to = match[2] ? Number(match[2]) : from;
  if (from > to) {
    issues.push(`${label} range start exceeds end: ${text}`);
    return null;
  }
  return { from, to };
}

function parseStyleLevels(text: string, issues: string[]): TocStyleLevel[] {
  const parts = text.split(',').map((part) => part.trim());
  if (parts.length % 2 !== 0) {
    issues.push(`\\t expects style,level pairs, got: ${text}`);
    return [];
  }
  const out: TocStyleLevel[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < parts.length; i += 2) {
    const style = parts[i] as string;
    const levelText = parts[i + 1] as string;
    if (!style) {
      issues.push('\\t style name is empty');
      continue;
    }
    if (!/^[1-9]$/.test(levelText)) {
      issues.push(`\\t level for style ${style} must be 1-9, got: ${levelText}`);
      continue;
    }
    if (seen.has(style.toLowerCase())) {
      issues.push(`\\t style mapped twice: ${style}`);
      continue;
    }
    seen.add(style.toLowerCase());
    out.push({ style, level: Number(levelText) });
  }
  return out;
}

/** Switches taking a required argument, and flag switches, per field. */
const TOC_ARG_SWITCHES = new Set(['o', 't', 'l', 'p', 'b', 'c', 'a', 's', 'd']);
const TOC_FLAG_SWITCHES = new Set(['u', 'h', 'w', 'x', 'z']);
const TOC_OPTIONAL_SWITCHES = new Set(['f', 'n']);

function applyTocFlag(field: TocField, name: string): void {
  if (name === 'u') field.useOutlineLevels = true;
  else if (name === 'h') field.hyperlinks = true;
  else if (name === 'w') field.preserveTabs = true;
  else if (name === 'x') field.preserveNewlines = true;
  else field.hideInWebLayout = true;
}

function applyTocArg(field: TocField, name: string, arg: string, issues: string[]): void {
  if (name === 'o') field.outlineLevels = parseRange(arg, '\\o', issues);
  else if (name === 't') field.styleLevels = parseStyleLevels(arg, issues);
  else if (name === 'l') field.tcLevels = parseRange(arg, '\\l', issues);
  else if (name === 'p') field.separator = arg;
  else if (name === 'b') field.bookmark = arg.trim();
  else if (name === 'c') field.captionLabel = arg.trim();
  else if (name === 'a') field.captionIdentifier = arg.trim();
  else if (name === 's') field.sequenceIdentifier = arg.trim();
  else field.sequenceSeparator = arg;
}

function applyTocOptional(
  field: TocField,
  name: string,
  arg: string | null,
  issues: string[],
): void {
  if (name === 'f') {
    field.useTcFields = true;
    field.tcIdentifier = (arg ?? '').trim();
  } else {
    field.omitPageLevels = arg === null ? 'all' : parseRange(arg, '\\n', issues);
  }
}

export function parseTocField(instruction: string): TocParseResult {
  const issues: string[] = [];
  const tokens = tokenize(str(instruction, 4000), issues);
  const head = tokens[0];
  if (head?.kind !== 'word' || head?.text.toUpperCase() !== 'TOC') {
    return { field: null, issues: ['not a TOC field instruction', ...issues] };
  }
  const field = normalizeTocField({});
  const seen = new Set<string>();
  let i = 1;
  while (i < tokens.length) {
    const token = tokens[i] as Token;
    i += 1;
    if (token.kind !== 'switch') {
      issues.push(`unexpected argument: ${token.text}`);
      continue;
    }
    const name = token.text;
    if (seen.has(name)) issues.push(`duplicate switch \\${name}`);
    seen.add(name);
    const next = tokens[i];
    const takeArg = (): string | null => {
      if (next && next.kind !== 'switch') {
        i += 1;
        return next.text;
      }
      return null;
    };
    if (TOC_FLAG_SWITCHES.has(name)) {
      applyTocFlag(field, name);
    } else if (TOC_OPTIONAL_SWITCHES.has(name)) {
      applyTocOptional(field, name, takeArg(), issues);
    } else if (TOC_ARG_SWITCHES.has(name)) {
      const arg = takeArg();
      if (arg === null || arg.trim() === '') {
        issues.push(`switch \\${name} requires an argument`);
      } else {
        applyTocArg(field, name, arg, issues);
      }
    } else {
      issues.push(`unsupported switch \\${name}`);
      takeArg();
    }
  }
  issues.push(...tocFieldIssues(field));
  return { field: issues.length > 0 ? null : normalizeTocField(field), issues };
}

export function parseTcField(instruction: string): TcParseResult {
  const issues: string[] = [];
  const tokens = tokenize(str(instruction, 4000), issues);
  const head = tokens[0];
  if (head?.kind !== 'word' || head?.text.toUpperCase() !== 'TC') {
    return { field: null, issues: ['not a TC field instruction', ...issues] };
  }
  const field = normalizeTcField({});
  const seen = new Set<string>();
  let i = 1;
  let haveText = false;
  while (i < tokens.length) {
    const token = tokens[i] as Token;
    i += 1;
    if (token.kind !== 'switch') {
      if (haveText) issues.push(`unexpected argument: ${token.text}`);
      else {
        field.text = token.text.trim();
        haveText = true;
      }
      continue;
    }
    const name = token.text;
    if (seen.has(name)) issues.push(`duplicate switch \\${name}`);
    seen.add(name);
    const next = tokens[i];
    const takeArg = (): string | null => {
      if (next && next.kind !== 'switch') {
        i += 1;
        return next.text;
      }
      return null;
    };
    if (name === 'n') {
      field.omitPageNumber = true;
    } else if (name === 'f' || name === 'l') {
      const arg = takeArg();
      if (arg === null || arg.trim() === '') {
        issues.push(`switch \\${name} requires an argument`);
      } else if (name === 'f') {
        field.identifier = arg.trim();
      } else if (/^[1-9]$/.test(arg.trim())) {
        field.level = Number(arg.trim());
      } else {
        issues.push(`\\l level must be 1-9, got: ${arg}`);
      }
    } else {
      issues.push(`unsupported switch \\${name}`);
      takeArg();
    }
  }
  if (!field.text) issues.push('missing entry text');
  return { field: issues.length > 0 ? null : normalizeTcField(field), issues };
}

/** Mapped TOC level for a paragraph style name, or null when unmapped. */
export function tocStyleLevel(fieldValue: unknown, styleName: string): number | null {
  const wanted = styleName.trim().toLowerCase();
  if (!wanted) return null;
  const hit = normalizeTocField(fieldValue).styleLevels.find(
    (entry) => entry.style.toLowerCase() === wanted,
  );
  return hit ? hit.level : null;
}

export interface TocFieldConversion {
  field: TocField;
  losses: string[];
}

/** Editor options → TOC field; style/leader/title have no switch. */
export function tocFieldFromOptions(optionsValue: unknown): TocFieldConversion {
  const options = normalizeTocOptions(optionsValue);
  const losses: string[] = [];
  if (options.style !== 'classic') losses.push(`TOC format style ${options.style}`);
  if (options.leader !== 'dots') losses.push(`tab leader ${options.leader}`);
  if (!options.rightAlignPageNumbers) losses.push('page numbers not right-aligned');
  if (options.title !== 'Contents') losses.push(`TOC title ${options.title}`);
  return {
    field: normalizeTocField({
      outlineLevels: { from: 1, to: options.levels },
      useOutlineLevels: options.useOutlineLevels,
      // tocEntries() always collects TC marks, so the field must say so.
      useTcFields: true,
      hyperlinks: options.hyperlinks,
      omitPageLevels: options.showPageNumbers ? null : 'all',
    }),
    losses,
  };
}

export interface TocOptionsConversion {
  options: TocOptions;
  losses: string[];
}

/** TOC field → editor options; field-only switches are named losses. */
export function tocOptionsFromField(fieldValue: unknown): TocOptionsConversion {
  const field = normalizeTocField(fieldValue);
  const losses: string[] = [];
  if (field.styleLevels.length > 0) losses.push('\\t style-to-level mapping');
  if (field.tcIdentifier) losses.push(`\\f TC identifier filter ${field.tcIdentifier}`);
  if (field.tcLevels) losses.push('\\l TC level range');
  if (!field.useTcFields) losses.push('TC fields excluded (editor always collects them)');
  if (field.bookmark) losses.push(`\\b bookmark scope ${field.bookmark}`);
  if (field.separator) losses.push('\\p entry/page separator');
  if (field.captionLabel) losses.push(`\\c caption label ${field.captionLabel}`);
  if (field.captionIdentifier) losses.push('\\a caption identifier');
  if (field.sequenceIdentifier) losses.push('\\s chapter sequence');
  if (field.preserveTabs) losses.push('\\w preserve tabs');
  if (field.preserveNewlines) losses.push('\\x preserve newlines');
  if (field.hideInWebLayout) losses.push('\\z hide in web layout');
  if (field.omitPageLevels && field.omitPageLevels !== 'all') {
    losses.push('\\n omit page numbers for some levels only');
  }
  if (field.outlineLevels && field.outlineLevels.from > 1) {
    losses.push(`\\o outline levels start at ${field.outlineLevels.from}`);
  }
  return {
    options: normalizeTocOptions({
      levels: field.outlineLevels?.to ?? 3,
      showPageNumbers: field.omitPageLevels !== 'all',
      hyperlinks: field.hyperlinks,
      useOutlineLevels: field.useOutlineLevels,
    }),
    losses,
  };
}

/** Editor `tocEntryMark` attrs → TC field (identifier/omit ride along). */
export function tcFieldFromMark(attrs: Record<string, unknown> | undefined): TcField {
  const v = attrs ?? {};
  return normalizeTcField({
    text: v.text,
    identifier: v.identifier ?? v.entryType,
    level: v.level,
    omitPageNumber: v.omitPageNumber,
  });
}

export interface TcMarkConversion {
  mark: { text: string; level: number };
  losses: string[];
}

/** TC field → editor mark; identifier/omit have no mark attribute yet. */
export function tcMarkFromField(fieldValue: unknown): TcMarkConversion {
  const field = normalizeTcField(fieldValue);
  const losses: string[] = [];
  if (field.identifier) losses.push(`\\f identifier ${field.identifier}`);
  if (field.omitPageNumber) losses.push('\\n omit page number');
  return { mark: { text: field.text, level: field.level }, losses };
}

export interface TocFieldEntry {
  level: number;
  text: string;
  slug: string;
  source: 'heading' | 'outline' | 'style' | 'tc' | 'caption';
  omitPageNumber: boolean;
}

const inRange = (level: number, range: LevelRange): boolean =>
  level >= range.from && level <= range.to;

/**
 * Collect entries under a TOC field, in document order, one entry per
 * node. Precedence per block: `\t` style mapping, then heading level
 * inside `\o`, then `\u` paragraph outline level. TC marks collect
 * only under `\f`, filtered by identifier and `\l` levels; `\c`
 * collects captions of that label. A field with no source switch at
 * all is Word's bare TOC: heading levels 1–3. `\b` scopes collection
 * to the subtree carrying that bookmark (node attr `bookmark`, or a
 * `bookmark` node with `name`). Chapter sequence prefixes (`\s`) are
 * not rendered here — the editor has no pagination/chapter numbering
 * for TOC entries yet.
 */
interface RawEntry {
  level: number;
  text: string;
  source: TocFieldEntry['source'];
  omit: boolean;
}

function tcEntry(node: TiptapNode, field: TocField): RawEntry | null {
  if (!field.useTcFields) return null;
  const tc = tcFieldFromMark(node.attrs);
  const identifierOk = field.tcIdentifier === '' || tc.identifier === field.tcIdentifier;
  const levelOk = field.tcLevels === null || inRange(tc.level, field.tcLevels);
  return identifierOk && levelOk
    ? { level: tc.level, text: tc.text, source: 'tc', omit: tc.omitPageNumber }
    : null;
}

function captionEntry(node: TiptapNode, field: TocField): RawEntry | null {
  const attrs = node.attrs ?? {};
  const label = str(attrs.label, 255).trim();
  if (!field.captionLabel || label !== field.captionLabel) return null;
  const text = str(attrs.text).trim();
  return { level: 1, text: text ? `${label}: ${text}` : label, source: 'caption', omit: false };
}

function blockEntry(
  node: TiptapNode,
  field: TocField,
  outlineRange: LevelRange | null,
): RawEntry | null {
  const attrs = node.attrs ?? {};
  const mapped = tocStyleLevel(field, str(attrs.styleName ?? attrs.paragraphStyle, 255));
  const text = documentNodeText(node);
  if (mapped !== null) return { level: mapped, text, source: 'style', omit: false };
  if (node.type === 'heading' && outlineRange) {
    const level = clampLevel(attrs.level, 1);
    return inRange(level, outlineRange) ? { level, text, source: 'heading', omit: false } : null;
  }
  if (field.useOutlineLevels && typeof attrs.outlineLevel === 'number') {
    const level = clampLevel(attrs.outlineLevel, 1);
    return !outlineRange || inRange(level, outlineRange)
      ? { level, text, source: 'outline', omit: false }
      : null;
  }
  return null;
}

function nodeEntry(
  node: TiptapNode,
  field: TocField,
  outlineRange: LevelRange | null,
): RawEntry | null {
  if (node.type === 'tocEntryMark') return tcEntry(node, field);
  if (node.type === 'documentCaption') return captionEntry(node, field);
  if (node.type === 'heading' || node.type === 'paragraph') {
    return blockEntry(node, field, outlineRange);
  }
  return null;
}

export function collectTocFieldEntries(doc: TiptapNode, fieldValue: unknown): TocFieldEntry[] {
  const field = normalizeTocField(fieldValue);
  const hasSource =
    field.outlineLevels !== null ||
    field.styleLevels.length > 0 ||
    field.useOutlineLevels ||
    field.useTcFields ||
    field.captionLabel !== '';
  const outlineRange = field.outlineLevels ?? (hasSource ? null : { from: 1, to: 3 });
  const omitFor = (level: number): boolean =>
    field.omitPageLevels === 'all' ||
    (field.omitPageLevels !== null && inRange(level, field.omitPageLevels));

  const entries: TocFieldEntry[] = [];
  const visit = (node: TiptapNode, inBookmark: boolean): void => {
    const attrs = node.attrs ?? {};
    const scoped =
      inBookmark ||
      field.bookmark === '' ||
      attrs.bookmark === field.bookmark ||
      (node.type === 'bookmark' && attrs.name === field.bookmark);
    const raw = scoped ? nodeEntry(node, field, outlineRange) : null;
    const text = raw?.text.trim() ?? '';
    if (raw && text) {
      entries.push({
        level: raw.level,
        text,
        slug: slugify(text),
        source: raw.source,
        omitPageNumber: raw.omit || omitFor(raw.level),
      });
    }
    for (const child of node.content ?? []) visit(child, scoped);
  };
  visit(doc, false);
  return entries;
}

/** TC marks in a document as TC fields, document order. */
export function collectTcFields(doc: TiptapNode): TcField[] {
  const out: TcField[] = [];
  walkNodes(doc, (node) => {
    if (node.type === 'tocEntryMark') out.push(tcFieldFromMark(node.attrs));
  });
  return out;
}

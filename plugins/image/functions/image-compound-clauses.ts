/**
 * PLAN 96 (Image compound clauses flip): the mechanism that lets a
 * compound checklist box flip honestly. Most photoshop.md boxes bundle
 * several clauses ("Zoom tool: click zoom in, Alt-click out, drag
 * scrubby zoom, …"); a slice that lands one clause must not flip the
 * box. This module splits a box title into its clauses, tracks which
 * clauses carry verification evidence, and flips `- [ ]` to `- [x]`
 * only when every clause is verified — otherwise it refuses by naming
 * the missing clauses and leaves the markdown untouched (fail-closed).
 * Pure text logic, no I/O: callers own reading/writing the checklist.
 *
 * PLAN 65 refill hardening against the real photoshop.md shapes: a
 * substantive em-dash tail ("Purge: … — with memory readout") is a
 * clause to verify, not a note to drop — only PLAN/slice-scope/verified
 * tails are notes, anything unrecognised stays verifiable
 * (fail-closed). Semicolon segments carry their own head
 * ("History Brush: …; Art History Brush: …") or inherit the previous
 * one ("Snap: …; snap distance"), and commas inside (), [] or quotes
 * never split ("lock TTL clamped [5s,15min]").
 */

export interface CompoundClauses {
  /** Verifiable clauses, in checklist order. */
  clauses: string[];
  /** Trailing scope note ("— slice 35 scope (…)"), when present. */
  note: string | null;
}

/** Split on `separator` only at bracket depth zero, outside quotes. */
function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote: string | null = null;
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] as string;
    if (quote !== null) {
      if (char === quote) quote = null;
    } else if (char === '"' || char === '`') quote = char;
    else if (char === '(' || char === '[' || char === '{') depth += 1;
    else if (char === ')' || char === ']' || char === '}') depth = Math.max(0, depth - 1);
    else if (depth === 0 && text.startsWith(separator, index)) {
      parts.push(text.slice(start, index));
      start = index + separator.length;
      index = start - 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

/** Index of `separator` at bracket depth zero, outside quotes, or -1. */
function indexTopLevel(text: string, separator: string): number {
  let depth = 0;
  let quote: string | null = null;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] as string;
    if (quote !== null) {
      if (char === quote) quote = null;
    } else if (char === '"' || char === '`') quote = char;
    else if (char === '(' || char === '[' || char === '{') depth += 1;
    else if (char === ')' || char === ']' || char === '}') depth = Math.max(0, depth - 1);
    else if (depth === 0 && text.startsWith(separator, index)) return index;
  }
  return -1;
}

const cleanClause = (text: string): string => text.replace(/\s+/g, ' ').replace(/\.+$/, '').trim();

/** Em-dash tails that are evidence/scope notes, not clauses to verify. */
const NOTE_TAIL = /^(?:PLAN \d+\b|slice \d+ scope\b|verified\b|see Slice progress\b)/i;

/**
 * Split a checklist title into clauses. An em-dash tail is separated
 * as a note only when it is a PLAN/slice-scope/verified note; any
 * other tail is substantive and joins the clauses (fail-closed).
 * Top-level ";" segments each carry their own "Head:" or inherit the
 * previous segment's head; headed segments split on top-level commas
 * and " + ", headless ones on " + " only (commas in a headless title
 * are noun lists, not separate verifiable clauses).
 */
export function splitCompoundClauses(title: string): CompoundClauses {
  const trimmed = title.trim();
  const noteAt = indexTopLevel(trimmed, ' — ');
  let body = trimmed;
  let note: string | null = null;
  if (noteAt >= 0) {
    const tail = trimmed.slice(noteAt + 3).trim();
    if (NOTE_TAIL.test(tail)) {
      body = trimmed.slice(0, noteAt);
      note = tail;
    } else {
      // Substantive tail: a further segment under the same head.
      body = `${trimmed.slice(0, noteAt)}; ${tail}`;
    }
  }
  const clauses: string[] = [];
  let head: string | null = null;
  for (const segment of splitTopLevel(body, ';')) {
    const colonAt = indexTopLevel(segment, ': ');
    let rest = segment;
    if (colonAt > 0) {
      head = cleanClause(segment.slice(0, colonAt));
      rest = segment.slice(colonAt + 2);
    }
    const parts = (head === null ? [rest] : splitTopLevel(rest, ', '))
      .flatMap((part) => splitTopLevel(part, ' + '))
      .map(cleanClause)
      .filter((clause) => clause.length > 0);
    for (const part of parts) clauses.push(head === null ? part : `${head}: ${part}`);
  }
  return { clauses: clauses.length > 0 ? clauses : [cleanClause(body)], note };
}

/** Stable matching key: case/punctuation-insensitive clause identity. */
export function clauseKey(clause: string): string {
  return clause
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

export interface CompoundClauseStatus {
  clauses: string[];
  verifiedClauses: string[];
  missingClauses: string[];
  total: number;
  /** True only when every clause carries verification evidence. */
  flippable: boolean;
}

export function compoundClauseStatus(
  title: string,
  verified: Iterable<string>,
): CompoundClauseStatus {
  const { clauses: mainClauses } = splitCompoundClauses(title);
  // A "; remains: …" list inside an evidence note names work that is
  // explicitly not done yet; it must carry evidence too, or a box
  // could flip while its own remains list is unverified.
  const seen = new Set(mainClauses.map(clauseKey));
  const clauses = [
    ...mainClauses,
    ...extractRemainingClauses(title).filter((clause) => !seen.has(clauseKey(clause))),
  ];
  const verifiedKeys = new Set([...verified].map(clauseKey).filter((key) => key.length > 0));
  const isVerified = (clause: string): boolean => {
    const key = clauseKey(clause);
    return key.length > 0 && verifiedKeys.has(key);
  };
  const verifiedClauses = clauses.filter(isVerified);
  const missingClauses = clauses.filter((clause) => !isVerified(clause));
  return {
    clauses,
    verifiedClauses,
    missingClauses,
    total: clauses.length,
    flippable: clauses.length > 0 && missingClauses.length === 0,
  };
}

export interface ChecklistItem {
  /** Zero-based line index in the markdown. */
  line: number;
  checked: boolean;
  title: string;
  /** Nearest preceding `## ` heading, or '' before the first one. */
  section: string;
  /**
   * Nearest preceding `### ` heading within the section, or '' when the
   * item sits directly under its `## ` heading. photoshop.md groups 66
   * boxes this way (§28 menu groups, §34 verification matrices, the
   * closing summary groups); without it those boxes report only their
   * parent section, so a slice picking work by section cannot tell
   * e.g. the File/Edit menu boxes from the Filter/View/Window/Help ones.
   */
  subsection: string;
}

export function parseChecklistItems(markdown: string): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  let section = '';
  let subsection = '';
  const lines = markdown.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (line.startsWith('### ')) subsection = line.slice(4).trim();
    else if (line.startsWith('## ')) {
      section = line.slice(3).trim();
      // A new section starts with no subsection: the previous
      // section's last `### ` must not leak into it.
      subsection = '';
    }
    const match = /^- \[([ x])\] (.+)$/.exec(line);
    if (match) {
      items.push({
        line: index,
        checked: match[1] === 'x',
        title: (match[2] ?? '').trim(),
        section,
        subsection,
      });
    }
  }
  return items;
}

export interface CompoundChecklistAudit {
  total: number;
  checked: number;
  open: number;
  /** Open boxes bundling more than one clause. */
  compoundOpen: number;
  /** Open boxes with a single clause (flippable in one slice). */
  singleOpen: number;
  /** Total clauses across open compound boxes. */
  openClauses: number;
}

export function auditCompoundChecklist(markdown: string): CompoundChecklistAudit {
  const items = parseChecklistItems(markdown);
  let compoundOpen = 0;
  let singleOpen = 0;
  let openClauses = 0;
  for (const item of items) {
    if (item.checked) continue;
    const { clauses: mainClauses } = splitCompoundClauses(item.title);
    const clauses = [...mainClauses, ...extractRemainingClauses(item.title)];
    openClauses += clauses.length;
    if (clauses.length > 1) compoundOpen += 1;
    else singleOpen += 1;
  }
  const checked = items.filter((item) => item.checked).length;
  return {
    total: items.length,
    checked,
    open: items.length - checked,
    compoundOpen,
    singleOpen,
    openClauses,
  };
}

export type CompoundFlipResult =
  | { ok: true; markdown: string; flippedTitle: string }
  | {
      ok: false;
      markdown: string;
      reason: 'item-missing' | 'item-ambiguous' | 'already-checked' | 'clauses-missing';
      missingClauses: string[];
    };

/**
 * Flip one compound box to checked, fail-closed: the exact title must
 * match exactly one open item and every clause must be verified.
 * Any refusal returns the markdown byte-identical with named clauses.
 */
export function flipCompoundClause(
  markdown: string,
  title: string,
  verified: Iterable<string>,
): CompoundFlipResult {
  const items = parseChecklistItems(markdown).filter((item) => item.title === title.trim());
  if (items.length === 0) {
    return { ok: false, markdown, reason: 'item-missing', missingClauses: [] };
  }
  if (items.length > 1) {
    return { ok: false, markdown, reason: 'item-ambiguous', missingClauses: [] };
  }
  const item = items[0] as ChecklistItem;
  if (item.checked) {
    return { ok: false, markdown, reason: 'already-checked', missingClauses: [] };
  }
  const status = compoundClauseStatus(item.title, verified);
  if (!status.flippable) {
    return {
      ok: false,
      markdown,
      reason: 'clauses-missing',
      missingClauses: status.missingClauses,
    };
  }
  const lines = markdown.split('\n');
  lines[item.line] = (lines[item.line] ?? '').replace('- [ ]', '- [x]');
  return { ok: true, markdown: lines.join('\n'), flippedTitle: item.title };
}

/**
 * Clauses from a "; remains: …" list, wherever it sits in the title
 * (in photoshop.md it trails the PLAN evidence note, e.g. "TIFF
 * read/write: … — PLAN 27 evidence: …; remains: layered/spot/CMYK/Lab
 * TIFF, compression+byte-order options, pyramid, XMP embedding").
 * Each item is prefixed "remains: " so evidence for it is explicit and
 * cannot be satisfied accidentally by a same-named main clause.
 * Items split on top-level commas and " and "; commas inside
 * parentheses stay intact and " + " stays one named item. A trailing
 * meta segment ("; compound box stays unchecked …") is not a clause.
 * No remains list means no extra clauses.
 */
export function extractRemainingClauses(title: string): string[] {
  const match = /\bremains:\s*/i.exec(title);
  if (!match) return [];
  let rest = title.slice(match.index + match[0].length);
  const metaAt = rest.search(/;\s*(?:compound box stays|stays unchecked)\b/i);
  if (metaAt >= 0) rest = rest.slice(0, metaAt);
  return splitTopLevel(rest, ',')
    .flatMap((part) => splitTopLevel(part, ' and '))
    .map(cleanClause)
    .filter((clause) => clause.length > 0)
    .map((clause) => `remains: ${clause}`);
}

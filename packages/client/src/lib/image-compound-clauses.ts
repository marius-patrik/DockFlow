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
 */

export interface CompoundClauses {
  /** Verifiable clauses, in checklist order. */
  clauses: string[];
  /** Trailing scope note ("— slice 35 scope (…)"), when present. */
  note: string | null;
}

/** Split on `separator` only at parenthesis depth zero. */
function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '(') depth += 1;
    else if (char === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0 && text.startsWith(separator, index)) {
      parts.push(text.slice(start, index));
      start = index + separator.length;
      index = start - 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

const cleanClause = (text: string): string =>
  text.replace(/\s+/g, ' ').replace(/\.+$/, '').trim();

/**
 * Split a checklist title into clauses. A trailing " — …" scope note
 * is separated first. "Head: a, b, c" yields "Head: a", "Head: b", …;
 * otherwise top-level ";" and " + " separate clauses (commas inside a
 * headless title are noun lists, not separate verifiable clauses).
 */
export function splitCompoundClauses(title: string): CompoundClauses {
  const trimmed = title.trim();
  const noteAt = trimmed.indexOf(' — ');
  const body = noteAt >= 0 ? trimmed.slice(0, noteAt) : trimmed;
  const note = noteAt >= 0 ? trimmed.slice(noteAt + 3).trim() : null;
  const colonAt = body.indexOf(': ');
  if (colonAt > 0) {
    const head = cleanClause(body.slice(0, colonAt));
    const rest = body.slice(colonAt + 2);
    const clauses = splitTopLevel(rest, ';')
      .flatMap((part) => splitTopLevel(part, ', '))
      .map(cleanClause)
      .filter((clause) => clause.length > 0)
      .map((clause) => `${head}: ${clause}`);
    if (clauses.length > 0) return { clauses, note };
  }
  const clauses = splitTopLevel(body, ';')
    .flatMap((part) => splitTopLevel(part, ' + '))
    .map(cleanClause)
    .filter((clause) => clause.length > 0);
  return { clauses: clauses.length > 0 ? clauses : [cleanClause(body)], note };
}

/** Stable matching key: case/punctuation-insensitive clause identity. */
export function clauseKey(clause: string): string {
  return clause
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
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
  const { clauses } = splitCompoundClauses(title);
  const verifiedKeys = new Set([...verified].map(clauseKey));
  const verifiedClauses = clauses.filter((clause) => verifiedKeys.has(clauseKey(clause)));
  const missingClauses = clauses.filter((clause) => !verifiedKeys.has(clauseKey(clause)));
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
}

export function parseChecklistItems(markdown: string): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  let section = '';
  const lines = markdown.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (line.startsWith('## ')) section = line.slice(3).trim();
    const match = /^- \[([ x])\] (.+)$/.exec(line);
    if (match) {
      items.push({
        line: index,
        checked: match[1] === 'x',
        title: (match[2] ?? '').trim(),
        section,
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
    const { clauses } = splitCompoundClauses(item.title);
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

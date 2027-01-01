/**
 * Requirements checkbox state must match row text (issue #1815).
 *
 * Canonical row grammar:
 *   - [x] <behaviour> — <evidence for every clause>
 *   - [ ] <behaviour> — Remaining: <open clause>. Implemented part: <subset>
 *
 * A checked row therefore never carries a remainder clause ("X remains",
 * "Remaining: …", "Y pending", "partial: …", "box stays open", "not
 * verified" / "unverified", "status-only" for a non-status behaviour),
 * anywhere in its full block: a row is its checkbox line plus every
 * indented continuation line, so a remainder parked on a wrapped line
 * counts exactly as one on the first line:
 * the remainder is split into its own open row titled
 * "<behaviour>: remaining part", preserving the remainder text verbatim.
 * An open row whose annotation describes an implemented subset must name
 * what remains with the `Remaining:` label, so "partial / landed / live"
 * in an open row reads as a subset, never as a contradiction.
 *
 * This script is the derivation, not a one-off edit: after rebasing onto
 * the row-identity foundation (#1814) or the plans-conversion contracts
 * (#1597-#1602), re-run with --write and the same reconciliation applies
 * to the new text. Row identity tokens, when present at the start of a
 * row, stay with the original row; split-off rows are left for the
 * identity allocator to name.
 *
 *   bun .dev/scripts/requirements-state.ts          # gate (check only)
 *   bun .dev/scripts/requirements-state.ts --write  # reconcile in place
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export interface StateFinding {
  file: string;
  line: number;
  kind: 'checked-remainder' | 'open-unlabelled-subset';
  text: string;
}

const ROW = /^(\s*)- \[([ x])\] (.*)$/;

/** Phrases that name unfinished work, as opposed to domain nouns. */
const REMAINDER_PATTERNS: RegExp[] = [
  /\bRemaining:/,
  /\bremains?\b(?!ing)/i,
  /\bbox stays open\b/i,
  /\bnot (live-)?verified\b/i,
  /\bunverified\b/i,
  /\bnot run\b/i,
  /\bawaits?\b/i,
  /\bpartial\s*[:—]/i,
  /;\s*partial\b/i,
  /\bpending\b(?!\s+(review|index|claim|state|retries|invitations?|accounts?|items?|requests?|age|depth|review))/i,
  /\bnot yet\b/i,
  /\bstill open\b/i,
  /\bbox held for\b/i,
  /\bheld for\b/i,
  /\bawaiting\b/i,
  /\brides §/i,
  /\bhost remainder\b/i,
  /\bfollow-up\b/i,
  /\bdecision (is )?pending\b/i,
  /\bcheck pending\b/i,
  /\bverify pending\b/i,
  /\bstatus-only\b/i,
  /\bguidance-only\b/i,
  /\bnot (implemented|wired|supported|faked)\b/i,
  /\bTODO\b/,
  // Sheet/slide shorthand: "(sheet.cut moves range; objects open)" —
  // a parenthetical clause ending in bare "open" names the unbuilt
  // part of a checked row (issue #1773 sheet checked-open rows).
  /(?:^|;)\s*[^;()]*\bopen\s*(?:\)|$)/i,
  /\([^()]*\bopen\)/i,
  /;\s*[^;()]*\bopen\s+—/i,
  /\bno [^;()]*\byet\b/i,
  // Same shorthand with a named home: "; theme recolouring open in
  // Themes & Styles)", "; SmartArt open §16)".
  /;\s*[^;()]*\bopen\s+(?:in\s+[^;()]+|§\s*\d+)\s*\)/i,
  /\b(?:below|box|row|clause|part)\s+stays open\b/i,
  /\bdoes(?: not|n't) exist yet\b/i,
  /\bnot tested live\b/i,
  /\bpartial implementation\b/i,
  // Deferred/later as a parenthetical remainder, not lazy loading or
  // move-earlier/later behaviour.
  /;\s*[^;()]*\b(?:deferred|later)\s*\)/i,
  /\bvia [^;()]*\blater\s*\)/i,
];

/** Noun uses that are behaviour, not hedges: "partial index", "pending review". */
function stripNounUses(text: string): string {
  return (
    text
      .replace(
        /\bpartial (unique|index|indexes|selection|length|clone|claim|undelivered|pending)\b/gi,
        '',
      )
      .replace(/\bstatus='pending'/gi, '')
      .replace(/\b(PENDING|ACTIVE)\b/g, '')
      .replace(/\boldest-pending\b/gi, '')
      .replace(/\bpending (review|invitations?|accounts?)\b/gi, '')
      .replace(/\btime remaining\b/gi, '')
      .replace(/\bremaining (time|units?|timestamp-ordered)\b/gi, '')
      .replace(/\bshape remains live\b/gi, '')
      .replace(/\bremains? live\b/gi, '')
      .replace(/\bremains? (possible|the fallback)\b/gi, '')
      .replace(/\bicon remains\b/gi, '')
      // Historical slice references ("TODO row 47 slice: …") name where
      // work came from, not work still owed.
      .replace(/\bTODO rows? [\d/]+\b/gi, '')
      // Identifier / enum / noun uses of pending: `assistant.pending`,
      // `wakeStatus pending/due/missed`, pending sweep/labels, invites pending.
      .replace(/\.pending\b/gi, '')
      .replace(/\bpending\/(due|missed|none)\b/gi, '')
      .replace(/\bpending (sweep|labels?)\b/gi, '')
      .replace(/\binvites pending\b/gi, '')
      .replace(/\bpending-conflict\b/gi, '')
      // "no raw `type="number"` remains in CAD" states a zero count.
      .replace(/\bno raw [^.;]*?\bremains\b/gi, '')
      // "opens a follow-up issue" is behaviour, not deferred work.
      .replace(/\bfollow-up issue\b/gi, '')
      // "on panel open" / "advanced open" name a moment/section.
      .replace(/\bon panel open\b/gi, '')
      .replace(/\bon open\b/gi, '')
      .replace(/\bhas no method yet\b/gi, '')
      .replace(/\bno money columns yet\b/gi, '')
      .replace(/nothing here yet/gi, '')
      .replace(/\bvideo open —/gi, '')
      .replace(/\bquick-open\b/gi, '')
      .replace(/\badvanced open\b/gi, '')
  );
}

export function hasRemainderClause(text: string): boolean {
  const cleaned = stripNounUses(text);
  return REMAINDER_PATTERNS.some((pattern) => pattern.test(cleaned));
}

/** Remainder patterns other than the status-surface ones. */
const NON_STATUS_REMAINDER_PATTERNS = REMAINDER_PATTERNS.filter(
  (pattern) => !/status-only|guidance-only/.test(pattern.source),
);

/** Annotation text after the ` — ` separator, or a trailing `(slice …)` group. */
export function rowAnnotation(text: string): string {
  const dash = text.indexOf(' — ');
  if (dash >= 0) return text.slice(dash + 3);
  const paren = text.match(/\s\((?:slice|partial|PLAN|batch)[^)]*\)\s*$/i);
  return paren ? paren[0] : '';
}

export function rowHead(text: string): string {
  const dash = text.indexOf(' — ');
  const head = dash >= 0 ? text.slice(0, dash) : text;
  return head.replace(/\s\((?:slice|partial|PLAN|batch)[^)]*\)\s*$/i, '').trim();
}

/** Implemented-subset markers inside an annotation. */
const SUBSET_PATTERNS: RegExp[] = [
  /\bpartial\b/i,
  /\blanded\b/i,
  /\ball live\b/i,
  /\b\w+ live\b/i,
  /\blive in\b/i,
  /\bimplemented subset\b/i,
  /\bon branch\b/i,
];

export function hasImplementedSubset(text: string): boolean {
  const annotation = rowAnnotation(text);
  if (!annotation) return false;
  return SUBSET_PATTERNS.some((pattern) => pattern.test(annotation));
}

export interface RowBlock {
  /** 0-based index of the checkbox line. */
  start: number;
  /** 0-based index one past the last line of the block. */
  end: number;
  indent: string;
  checked: boolean;
  /** Checkbox-line body, id carrier stripped. */
  body: string;
  /** Whole block text (checkbox body + continuations), space-joined. */
  text: string;
}

/**
 * Enumerate checkbox row blocks: a checkbox line plus its indented
 * continuation lines. A blank line, a heading, or the next checkbox
 * (nested checkboxes are their own rows) ends the block.
 */
export function rowBlocks(lines: string[]): RowBlock[] {
  const blocks: RowBlock[] = [];
  for (let i = 0; i < lines.length; i++) {
    const match = (lines[i] ?? '').match(ROW);
    if (!match) continue;
    const indent = match[1] ?? '';
    let end = i + 1;
    while (end < lines.length) {
      const line = lines[end] ?? '';
      if (line.trim() === '' || ROW.test(line)) break;
      const lineIndent = line.length - line.trimStart().length;
      if (lineIndent <= indent.length) break;
      end++;
    }
    const body = (match[3] ?? '').replace(/\s*<!-- req:[a-z0-9-]+ -->\s*$/, '');
    const text = [body, ...lines.slice(i + 1, end).map((line) => line.trim())]
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    blocks.push({ start: i, end, indent, checked: match[2] === 'x', body, text });
    i = end - 1;
  }
  return blocks;
}

export function stateFindings(file: string, text: string): StateFinding[] {
  const findings: StateFinding[] = [];
  for (const block of rowBlocks(text.split('\n'))) {
    if (block.checked && hasRemainderClause(block.text) && !isStatusBehaviour(block.text)) {
      findings.push({
        file,
        line: block.start + 1,
        kind: 'checked-remainder',
        text: block.text,
      });
    }
    if (!block.checked && hasImplementedSubset(block.text) && !/\bRemaining:/.test(block.text)) {
      findings.push({
        file,
        line: block.start + 1,
        kind: 'open-unlabelled-subset',
        text: block.text,
      });
    }
  }
  return findings;
}

/** A row whose behaviour is itself a status surface may say
 * status-only — that phrase alone. Any other remainder clause in the
 * block still counts, however the head is worded. */
function isStatusBehaviour(text: string): boolean {
  const head = rowHead(text).toLowerCase();
  if (!/\bstatus\b/.test(head)) return false;
  const cleaned = stripNounUses(text);
  return !NON_STATUS_REMAINDER_PATTERNS.some((pattern) => pattern.test(cleaned));
}

/** Split on semicolons that are not inside backticks. */
function splitClauses(text: string): string[] {
  const clauses: string[] = [];
  let current = '';
  let inTicks = false;
  for (const char of text) {
    if (char === '`') inTicks = !inTicks;
    if (char === ';' && !inTicks) {
      clauses.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  clauses.push(current);
  return clauses;
}

function cleanClause(clause: string): string {
  let cleaned = clause
    .replace(/^\s+/, '')
    .replace(/\s+$/, '')
    .replace(/^\(+/, '')
    .replace(/\)+$/, '')
    .replace(/^(remains?|remaining|partial)\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  // Drop an unmatched opening parenthesis left by clause extraction.
  const opens = (cleaned.match(/\(/g) ?? []).length;
  const closes = (cleaned.match(/\)/g) ?? []).length;
  if (opens > closes) cleaned = cleaned.replace(/\s*\([^()]*$/, '').trim();
  if (closes > opens) cleaned = cleaned.replace(/\)+$/, '').trim();
  return cleaned;
}

/**
 * Partition a row body into kept text and remainder clauses.
 * Remainder clauses are preserved verbatim (minus surrounding
 * punctuation); `partial: X` keeps X as the implemented subset and
 * reports the generic remainder, because X describes what exists.
 */
export function partitionRemainder(body: string): { kept: string; remainder: string[] } {
  const remainder: string[] = [];
  let text = body;

  // `partial: <subset>` / `partial <date>: <subset>` describes the subset.
  text = text.replace(/\bpartial(\s+\d{4}-\d{2}-\d{2})?\s*:/gi, () => {
    remainder.push('the full behaviour beyond the implemented subset');
    return 'implemented subset:';
  });
  text = text.replace(/\bpartial\s+(slices?|batch|PLAN)\b/gi, (_m, kind: string) => {
    remainder.push('the full behaviour beyond the implemented subset');
    return `${kind}`;
  });
  text = text.replace(/;\s*partial\b/gi, () => {
    remainder.push('the full behaviour beyond the implemented subset');
    return '; implemented subset';
  });

  text = text.replace(/\bpartial\s*\(/gi, 'implemented subset (');
  text = text.replace(/\b(slice \d+) partial\s*:/gi, '$1 implemented subset:');
  text = text.replace(/\bpartial (\d{4}-\d{2}-\d{2})/gi, 'implemented subset $1');

  // Parenthetical groups carrying a remainder clause.
  text = text.replace(/\(([^()]*)\)/g, (whole, inner: string) => {
    if (!hasRemainderClause(`(${inner})`)) return whole;
    const parts = splitClauses(inner);
    const keptParts = parts.filter((part) => !hasRemainderClause(`; ${part})`));
    for (const part of parts) {
      if (hasRemainderClause(`; ${part})`)) remainder.push(cleanClause(part));
    }
    if (keptParts.length === 0) return '';
    return `(${keptParts.map(cleanClause).join('; ')})`;
  });

  // Semicolon clauses carrying a remainder.
  const clauses = splitClauses(text);
  const keptClauses: string[] = [];
  for (const clause of clauses) {
    // The head clause (before any annotation) is behaviour, not a hedge,
    // unless it is itself a remainder statement after the separator.
    if (hasRemainderClause(clause) && clause.includes(' — ')) {
      const [head, ...rest] = clause.split(' — ');
      const annotation = rest.join(' — ');
      const comma = annotation.match(/^(.*),\s+([^,]*\b(?:remains?|pending)\b[^,]*)$/i);
      if (comma && hasRemainderClause(comma[2] ?? '')) {
        keptClauses.push(`${head} — ${comma[1]}`);
        remainder.push(cleanClause(comma[2] ?? ''));
      } else {
        keptClauses.push(head ?? clause);
        remainder.push(cleanClause(annotation));
      }
    } else if (hasRemainderClause(clause) && keptClauses.length > 0) {
      remainder.push(cleanClause(clause));
    } else {
      keptClauses.push(clause);
    }
  }
  text = keptClauses.join(';');

  // A trailing sentence that is purely a remainder statement.
  text = text.replace(/\.\s+([^.]*\b(?:remains?|pending)\b[^.]*)\.?$/i, (_m, sentence: string) => {
    if (hasRemainderClause(sentence)) {
      remainder.push(cleanClause(sentence));
      return '';
    }
    return _m;
  });

  // A final comma clause that is purely a remainder statement:
  // "… operators + Ctrl+B, modal drag + loop slide remain".
  const comma = text.match(/^(.*),\s+([^,]*\b(?:remains?|pending)\b[^,]*)$/i);
  if (comma && hasRemainderClause(comma[2] ?? '') && (comma[1] ?? '').includes(' — ')) {
    remainder.push(cleanClause(comma[2] ?? ''));
    text = comma[1] ?? text;
  }

  const kept = text
    .replace(/\s+—\s*$/, '')
    .replace(/;\s*$/, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([;)])/g, '$1')
    .trim();
  const specific = remainder.filter(
    (item) => item !== 'the full behaviour beyond the implemented subset',
  );
  return {
    kept,
    remainder: [...new Set((specific.length > 0 ? specific : remainder).filter(Boolean))],
  };
}

/**
 * Reconcile one checklist file; returns the new text. Idempotent.
 *
 * Single-line rows split as described above. A multi-line block cannot
 * be partitioned clause-by-clause without mangling its wrapped prose,
 * so a checked block carrying a remainder is unchecked whole — the
 * honest state — and an open block describing an implemented subset
 * without a `Remaining:` label gains one as a continuation line.
 * Hand-cleaning a block (deleting a remainder a later evidence line
 * superseded, or splitting it into its own row) is always preferred;
 * this is the fail-honest fallback, never a silent pass.
 */
export function reconcileChecklist(text: string): string {
  const lines = text.split('\n');
  const blocks = new Map(rowBlocks(lines).map((block) => [block.start, block]));
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const block = blocks.get(i);
    if (!block) {
      out.push(lines[i] ?? '');
      continue;
    }
    if (block.end - block.start === 1) {
      out.push(...reconcileSingleLine(lines, block));
      continue;
    }
    const blockLines = lines.slice(block.start, block.end);
    const needsRemaining = hasImplementedSubset(block.text) && !/\bRemaining:/.test(block.text);
    if (block.checked && hasRemainderClause(block.text) && !isStatusBehaviour(block.text)) {
      out.push((blockLines[0] ?? '').replace('- [x]', '- [ ]'), ...blockLines.slice(1));
      if (needsRemaining) out.push(`${block.indent}  Remaining: ${GENERIC_REMAINDER}.`);
    } else if (!block.checked && needsRemaining) {
      out.push(...blockLines, `${block.indent}  Remaining: ${GENERIC_REMAINDER}.`);
    } else {
      out.push(...blockLines);
    }
    i = block.end - 1;
  }
  return out.join('\n');
}

const GENERIC_REMAINDER =
  'the clauses of this row not covered by the implemented part, verified end to end';

function reconcileSingleLine(lines: string[], block: RowBlock): string[] {
  const out: string[] = [];
  const existingTitles = new Set(
    lines
      .map((line) => line.match(ROW)?.[3])
      .filter((body): body is string => Boolean(body))
      .map((body) => rowHead(body).toLowerCase()),
  );

  for (const line of [lines[block.start] ?? '']) {
    const match = line.match(ROW);
    if (!match) {
      out.push(line);
      continue;
    }
    const indent = match[1] ?? '';
    const checked = match[2] === 'x';
    const rawBody = match[3] ?? '';
    const carrier = rawBody.match(/\s*<!-- req:[a-z0-9-]+ -->\s*$/)?.[0].trim() ?? '';
    const body = carrier ? rawBody.replace(/\s*<!-- req:[a-z0-9-]+ -->\s*$/, '') : rawBody;
    const withCarrier = (row: string) => (carrier ? `${row} ${carrier}` : row);

    if (checked && hasRemainderClause(body) && !isStatusBehaviour(body)) {
      const { kept, remainder } = partitionRemainder(body);
      if (remainder.length > 0 && !hasRemainderClause(kept)) {
        out.push(withCarrier(`${indent}- [x] ${kept}`));
        const head = rowHead(body)
          .replace(/\s*\([^()]*$/, '')
          .trim();
        const title = `${head}: remaining part`;
        if (!existingTitles.has(title.toLowerCase())) {
          out.push(`${indent}- [ ] ${title} — Remaining: ${remainder.join('; ')}`);
          existingTitles.add(title.toLowerCase());
        }
        continue;
      }
      // Could not partition cleanly: unchecking is the honest state.
      out.push(withCarrier(`${indent}- [ ] ${body}`));
      continue;
    }

    if (!checked && hasImplementedSubset(body) && !/\bRemaining:/.test(body)) {
      const { kept, remainder } = partitionRemainder(body);
      const head = rowHead(body);
      const annotation = rowAnnotation(kept)
        .replace(/^\s*—\s*/, '')
        .trim();
      const implemented = annotation || kept.slice(head.length).trim();
      const remaining =
        remainder.length > 0
          ? remainder.join('; ')
          : 'the clauses of this row not covered by the implemented part, verified end to end';
      const implementedText = implemented
        ? ` Implemented part: ${implemented.replace(/^\(|\)$/g, '')}`
        : '';
      out.push(withCarrier(`${indent}- [ ] ${head} — Remaining: ${remaining}.${implementedText}`));
      continue;
    }

    out.push(line);
  }
  return out;
}

if (import.meta.main) {
  const root = path.resolve(import.meta.dir, '../..');
  const dir = path.join(root, '.agents/requirements');
  const files = readdirSync(dir)
    .filter((name) => name.endsWith('.md'))
    .sort();
  const write = process.argv.includes('--write');
  let findings = 0;
  let changed = 0;
  for (const name of files) {
    const file = `.agents/requirements/${name}`;
    const text = readFileSync(path.join(dir, name), 'utf8');
    if (write) {
      const next = reconcileChecklist(text);
      if (next !== text) {
        writeFileSync(path.join(dir, name), next);
        changed++;
      }
    } else {
      for (const finding of stateFindings(file, text)) {
        findings++;
        console.error(
          `requirements-state: FAIL ${finding.file}:${finding.line} ${finding.kind}: ${finding.text.slice(0, 160)}`,
        );
      }
    }
  }
  if (write) {
    console.log(`requirements-state: reconciled ${changed} files`);
  } else if (findings === 0) {
    console.log(
      `requirements-state: ok — checkbox state matches row text in ${files.length} files`,
    );
  }
  process.exit(write || findings === 0 ? 0 : 1);
}

/**
 * Test message diffs for assertion failures (VS Code parity §13,
 * PLAN 45): the engine behind VS Code's `TestMessage.diff(expected,
 * actual)` — a test failure carrying an expected and an actual value
 * renders as a diff, not as two opaque blobs in the output panel.
 * Pure, shared client/server; the Testing view, gutter and diff
 * editor wiring remain.
 *
 * Fail-closed with named issues: a message with no expected or no
 * actual value, or a location with no path / a non-1-based line, is
 * reported, never rendered as a guessed diff. Parsing an assertion
 * message only extracts expected/actual from formats that name both
 * sides explicitly; anything else returns null instead of inventing
 * a split. Identical values are a named outcome, not an empty diff
 * pretending a failure changed something.
 */

export interface TestMessageLocation {
  path: string;
  /** 1-based line in the test source. */
  line: number;
  /** 1-based column, when the runner reports one. */
  column?: number | undefined;
}

export interface TestMessageDiffInput {
  message?: string | undefined;
  expected?: string | undefined;
  actual?: string | undefined;
  location?: TestMessageLocation | undefined;
}

export interface TestMessageDiffIssue {
  code:
    | 'missing-expected'
    | 'missing-actual'
    | 'missing-location-path'
    | 'invalid-location-line'
    | 'invalid-location-column';
  message: string;
}

export type DiffRowKind = 'context' | 'removed' | 'added';

export interface DiffRow {
  kind: DiffRowKind;
  text: string;
  /** 1-based line in the expected value; absent on added rows. */
  expectedLine?: number | undefined;
  /** 1-based line in the actual value; absent on removed rows. */
  actualLine?: number | undefined;
}

export interface DiffHunk {
  /** Unified-diff header, e.g. `@@ -2,5 +2,5 @@`. */
  header: string;
  rows: DiffRow[];
}

export interface InlineSegment {
  text: string;
  changed: boolean;
}

export interface PairedLineDiff {
  expectedLine: number;
  actualLine: number;
  expected: InlineSegment[];
  actual: InlineSegment[];
}

export interface TestMessageDiff {
  identical: boolean;
  rows: DiffRow[];
  hunks: DiffHunk[];
  /** Word-level segments for removed/added lines paired in order. */
  paired: PairedLineDiff[];
  summary: {
    added: number;
    removed: number;
    unchanged: number;
    /** 1-based expected-side line of the first change, if any. */
    firstDifferenceLine?: number | undefined;
  };
}

export type TestMessageDiffResult =
  { ok: true; diff: TestMessageDiff } | { ok: false; issues: TestMessageDiffIssue[] };

export interface TestMessageDiffOptions {
  /** Context rows kept around each change in hunks. Default 3. */
  contextLines?: number | undefined;
}

/** Above this many middle-line pairs the LCS table is skipped and the
 * middle is one replace block — still a correct diff, just coarser. */
const MAX_LCS_CELLS = 250_000;

/** Split keeping a trailing newline visible as a final empty line, so
 * `"a\n"` vs `"a"` is a real one-line difference, not identical. */
function splitLines(value: string): string[] {
  return value.replace(/\r\n?/g, '\n').split('\n');
}

/**
 * Line diff via common prefix/suffix trim, then LCS over the middle.
 * Removed rows precede added rows inside each change block, matching
 * unified-diff order.
 */
export function diffLines(expected: string, actual: string): DiffRow[] {
  const a = splitLines(expected);
  const b = splitLines(actual);
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  const rows: DiffRow[] = [];
  for (let i = 0; i < prefix; i += 1) {
    rows.push({
      kind: 'context',
      text: a[i] as string,
      expectedLine: i + 1,
      actualLine: i + 1,
    });
  }
  const midA = a.slice(prefix, a.length - suffix);
  const midB = b.slice(prefix, b.length - suffix);
  rows.push(...diffMiddle(midA, midB, prefix));
  for (let i = 0; i < suffix; i += 1) {
    const aIndex = a.length - suffix + i;
    const bIndex = b.length - suffix + i;
    rows.push({
      kind: 'context',
      text: a[aIndex] as string,
      expectedLine: aIndex + 1,
      actualLine: bIndex + 1,
    });
  }
  return rows;
}

function diffMiddle(midA: string[], midB: string[], offset: number): DiffRow[] {
  const removed = (index: number): DiffRow => ({
    kind: 'removed',
    text: midA[index] as string,
    expectedLine: offset + index + 1,
  });
  const added = (index: number): DiffRow => ({
    kind: 'added',
    text: midB[index] as string,
    actualLine: offset + index + 1,
  });
  if (midA.length === 0) return midB.map((_, i) => added(i));
  if (midB.length === 0) return midA.map((_, i) => removed(i));
  if (midA.length * midB.length > MAX_LCS_CELLS) {
    return [...midA.map((_, i) => removed(i)), ...midB.map((_, i) => added(i))];
  }
  // LCS lengths, row-major (midA.length + 1) x (midB.length + 1).
  const width = midB.length + 1;
  const table = new Uint32Array((midA.length + 1) * width);
  for (let i = midA.length - 1; i >= 0; i -= 1) {
    for (let j = midB.length - 1; j >= 0; j -= 1) {
      table[i * width + j] =
        midA[i] === midB[j]
          ? (table[(i + 1) * width + j + 1] as number) + 1
          : Math.max(table[(i + 1) * width + j] as number, table[i * width + j + 1] as number);
    }
  }
  // Walk the table collecting ops, then emit each change block with
  // its removed rows before its added rows.
  const rows: DiffRow[] = [];
  let block: DiffRow[] = [];
  const flush = () => {
    rows.push(
      ...block.filter((row) => row.kind === 'removed'),
      ...block.filter((row) => row.kind === 'added'),
    );
    block = [];
  };
  let i = 0;
  let j = 0;
  while (i < midA.length && j < midB.length) {
    if (midA[i] === midB[j]) {
      flush();
      rows.push({
        kind: 'context',
        text: midA[i] as string,
        expectedLine: offset + i + 1,
        actualLine: offset + j + 1,
      });
      i += 1;
      j += 1;
    } else if ((table[(i + 1) * width + j] as number) >= (table[i * width + j + 1] as number)) {
      block.push(removed(i));
      i += 1;
    } else {
      block.push(added(j));
      j += 1;
    }
  }
  while (i < midA.length) {
    block.push(removed(i));
    i += 1;
  }
  while (j < midB.length) {
    block.push(added(j));
    j += 1;
  }
  flush();
  return rows;
}

/** Group rows into hunks with `contextLines` of context per change;
 * overlapping or touching hunks merge. No changes, no hunks. */
export function diffHunks(rows: DiffRow[], contextLines = 3): DiffHunk[] {
  const context = Math.max(0, Math.floor(contextLines));
  const changeIndexes = rows
    .map((row, index) => (row.kind === 'context' ? -1 : index))
    .filter((index) => index >= 0);
  if (changeIndexes.length === 0) return [];
  const ranges: Array<{ start: number; end: number }> = [];
  for (const index of changeIndexes) {
    const start = Math.max(0, index - context);
    const end = Math.min(rows.length - 1, index + context);
    const last = ranges[ranges.length - 1];
    if (last && start <= last.end + 1) {
      last.end = Math.max(last.end, end);
    } else {
      ranges.push({ start, end });
    }
  }
  return ranges.map(({ start, end }) => {
    const hunkRows = rows.slice(start, end + 1);
    const expectedRows = hunkRows.filter((row) => row.expectedLine !== undefined);
    const actualRows = hunkRows.filter((row) => row.actualLine !== undefined);
    // A pure insertion/deletion hunk starts at the line before it on
    // the side with no rows (unified-diff convention).
    const before = rows.slice(0, start);
    const expectedStart =
      expectedRows[0]?.expectedLine ??
      [...before].reverse().find((row) => row.expectedLine !== undefined)?.expectedLine ??
      0;
    const actualStart =
      actualRows[0]?.actualLine ??
      [...before].reverse().find((row) => row.actualLine !== undefined)?.actualLine ??
      0;
    return {
      header: `@@ -${expectedStart},${expectedRows.length} +${actualStart},${actualRows.length} @@`,
      rows: hunkRows,
    };
  });
}

function tokenize(line: string): string[] {
  return line.match(/\s+|[^\s]+/g) ?? [];
}

/** Word-level segments for one removed/added line pair: unchanged
 * tokens plain, the differing tokens flagged on each side. */
export function inlineLineDiff(
  expected: string,
  actual: string,
): { expected: InlineSegment[]; actual: InlineSegment[] } {
  const a = tokenize(expected);
  const b = tokenize(actual);
  let prefix = 0;
  while (prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) {
    prefix += 1;
  }
  let suffix = 0;
  while (
    suffix < a.length - prefix &&
    suffix < b.length - prefix &&
    a[a.length - 1 - suffix] === b[b.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  const segments = (tokens: string[]): InlineSegment[] => {
    const out: InlineSegment[] = [];
    const push = (text: string, changed: boolean) => {
      const last = out[out.length - 1];
      if (last && last.changed === changed) last.text += text;
      else out.push({ text, changed });
    };
    tokens.slice(0, prefix).forEach((token) => {
      push(token, false);
    });
    tokens.slice(prefix, tokens.length - suffix).forEach((token) => {
      push(token, true);
    });
    tokens.slice(tokens.length - suffix).forEach((token) => {
      push(token, false);
    });
    return out;
  };
  return { expected: segments(a), actual: segments(b) };
}

/** Pair removed/added rows inside each change block in order and
 * compute their inline segments; unpaired rows get no pair. */
export function pairedLineDiffs(rows: DiffRow[]): PairedLineDiff[] {
  const pairs: PairedLineDiff[] = [];
  let removedBlock: DiffRow[] = [];
  let addedBlock: DiffRow[] = [];
  const flush = () => {
    const count = Math.min(removedBlock.length, addedBlock.length);
    for (let i = 0; i < count; i += 1) {
      const removedRow = removedBlock[i] as DiffRow;
      const addedRow = addedBlock[i] as DiffRow;
      const inline = inlineLineDiff(removedRow.text, addedRow.text);
      pairs.push({
        expectedLine: removedRow.expectedLine as number,
        actualLine: addedRow.actualLine as number,
        expected: inline.expected,
        actual: inline.actual,
      });
    }
    removedBlock = [];
    addedBlock = [];
  };
  for (const row of rows) {
    if (row.kind === 'context') flush();
    else if (row.kind === 'removed') removedBlock.push(row);
    else addedBlock.push(row);
  }
  flush();
  return pairs;
}

/** Validate a test message diff input; every problem is named. */
export function validateTestMessageDiff(input: TestMessageDiffInput): TestMessageDiffIssue[] {
  const issues: TestMessageDiffIssue[] = [];
  if (input.expected === undefined) {
    issues.push({ code: 'missing-expected', message: 'Test message has no expected value' });
  }
  if (input.actual === undefined) {
    issues.push({ code: 'missing-actual', message: 'Test message has no actual value' });
  }
  if (input.location) {
    if (!input.location.path.trim()) {
      issues.push({
        code: 'missing-location-path',
        message: 'Test message location has no path',
      });
    }
    if (!Number.isInteger(input.location.line) || input.location.line < 1) {
      issues.push({
        code: 'invalid-location-line',
        message: 'Test message location line must be a 1-based integer',
      });
    }
    if (
      input.location.column !== undefined &&
      (!Number.isInteger(input.location.column) || input.location.column < 1)
    ) {
      issues.push({
        code: 'invalid-location-column',
        message: 'Test message location column must be a 1-based integer',
      });
    }
  }
  return issues;
}

/** Build the full diff for a test message, or the named issues. */
export function buildTestMessageDiff(
  input: TestMessageDiffInput,
  options: TestMessageDiffOptions = {},
): TestMessageDiffResult {
  const issues = validateTestMessageDiff(input);
  if (issues.length > 0) return { ok: false, issues };
  const rows = diffLines(input.expected as string, input.actual as string);
  const added = rows.filter((row) => row.kind === 'added').length;
  const removed = rows.filter((row) => row.kind === 'removed').length;
  const firstChange = rows.find((row) => row.kind !== 'context');
  return {
    ok: true,
    diff: {
      identical: added === 0 && removed === 0,
      rows,
      hunks: diffHunks(rows, options.contextLines ?? 3),
      paired: pairedLineDiffs(rows),
      summary: {
        added,
        removed,
        unchanged: rows.length - added - removed,
        ...(firstChange
          ? {
              firstDifferenceLine: firstChange.expectedLine ?? (firstChange.actualLine as number),
            }
          : {}),
      },
    },
  };
}

/** Render hunks as unified diff text with Expected/Actual labels —
 * the plain-text projection of the same diff the editor shows. */
export function renderUnifiedDiff(
  diff: TestMessageDiff,
  labels: { expected?: string; actual?: string } = {},
): string {
  if (diff.identical) return '';
  const lines = [`--- ${labels.expected ?? 'Expected'}`, `+++ ${labels.actual ?? 'Actual'}`];
  for (const hunk of diff.hunks) {
    lines.push(hunk.header);
    for (const row of hunk.rows) {
      const sign = row.kind === 'removed' ? '-' : row.kind === 'added' ? '+' : ' ';
      lines.push(`${sign}${row.text}`);
    }
  }
  return lines.join('\n');
}

export interface ParsedAssertion {
  expected: string;
  actual: string;
}

function labelledBlock(text: string, label: string, stopLabels: string[]): string | null {
  const pattern = new RegExp(`^\\s*${label}:\\s?(.*)$`, 'm');
  const match = pattern.exec(text);
  if (!match || match.index === undefined) return null;
  const rest = text.slice(match.index + match[0].length);
  const stop = stopLabels
    .map((stopLabel) => new RegExp(`^\\s*${stopLabel}:`, 'm').exec(rest)?.index)
    .filter((index): index is number => index !== undefined);
  const block = stop.length > 0 ? rest.slice(0, Math.min(...stop)) : rest;
  const value = [match[1] as string, ...block.replace(/^\n/, '').split('\n')].join('\n').trim();
  return value === '' ? null : value;
}

/**
 * Extract expected/actual from an assertion failure message, only
 * from formats that name both sides: Jest/Vitest `Expected:` /
 * `Received:` blocks, `expected:` / `actual:` blocks, JUnit
 * `expected: <…> but was: <…>`, and chai `expected X to equal Y`.
 * Anything else is null — the caller shows the raw message.
 */
export function parseAssertionMessage(text: string): ParsedAssertion | null {
  const junit = /expected:\s*<([\s\S]*?)>\s*but was:\s*<([\s\S]*?)>/.exec(text);
  if (junit) return { expected: junit[1] as string, actual: junit[2] as string };

  const expectedBlock = labelledBlock(text, 'Expected', ['Received', 'Actual']);
  const receivedBlock = labelledBlock(text, 'Received', ['Expected']);
  if (expectedBlock !== null && receivedBlock !== null) {
    return { expected: expectedBlock, actual: receivedBlock };
  }
  const lowerExpected = labelledBlock(text, 'expected', ['actual']);
  const lowerActual = labelledBlock(text, 'actual', ['expected']);
  if (lowerExpected !== null && lowerActual !== null) {
    return { expected: lowerExpected, actual: lowerActual };
  }

  const chai = /expected\s+([\s\S]+?)\s+to\s+(?:deeply\s+)?(?:equal|be)\s+([\s\S]+?)\s*$/.exec(
    text.trim(),
  );
  if (chai) {
    // Chai names the actual first: "expected <actual> to equal <expected>".
    return { expected: chai[2] as string, actual: chai[1] as string };
  }
  return null;
}

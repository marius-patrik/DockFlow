/**
 * Test result ingestion (VS Code parity §13, PLAN 44/45): parse the
 * observed output of a test run — bun, vitest, jest or node TAP — into
 * per-test results, apply them onto the Testing tree from
 * `vscode-testing.ts`, and reconcile the parsed counts against the
 * runner's own summary and exit code.
 *
 * Fail-closed, no invented state: a test the output never mentions
 * stays `unknown`; a result that matches no tree node, or matches
 * several ambiguously, is reported by name and not applied; a summary
 * or exit code that disagrees with the parsed results is a named
 * issue, never silently trusted over the per-test lines. Coverage and
 * assertion diffs are separate engines; this one only answers "what
 * did the runner actually report, and where does it land in the tree".
 */
import type {
  TestNode,
  TestRunner,
  TestStatus,
} from '@dockflow/plugin-code/functions/vscode-testing';

export type ObservedStatus = Extract<TestStatus, 'passed' | 'failed' | 'skipped'>;

export interface ObservedTestResult {
  /** Leaf test name, suite prefix stripped. */
  label: string;
  /** Enclosing suite names, outermost first (`a > b > label`). */
  suitePath: string[];
  /** Source file when the runner prints one (jest PASS/FAIL, vitest). */
  path?: string | undefined;
  status: ObservedStatus;
  durationMs?: number | undefined;
  /** Failure/error text the runner printed under the result, if any. */
  message?: string | undefined;
}

export interface TestRunSummary {
  passed: number;
  failed: number;
  skipped: number;
  total?: number | undefined;
}

export interface TestResultIssue {
  code:
    | 'empty-output'
    | 'unrecognised-output'
    | 'no-results'
    | 'duplicate-result'
    | 'summary-mismatch'
    | 'exit-code-mismatch'
    | 'unmatched-result'
    | 'ambiguous-match';
  message: string;
  label?: string | undefined;
}

export interface ParsedTestRun {
  runner: TestRunner | 'unknown';
  results: ObservedTestResult[];
  /** Runner-printed totals; null when the output carries none. */
  summary: TestRunSummary | null;
  issues: TestResultIssue[];
}

// ESC (0x1b) opens an ANSI colour sequence; built from its code point
// so the control character itself never sits in a regex literal.
const ANSI_RE = new RegExp(`${String.fromCharCode(0x1b)}\\[[0-9;]*m`, 'g');

export function stripAnsi(text: string): string {
  return text.replace(ANSI_RE, '');
}

function parseDurationMs(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  const match = /^([\d.]+)\s*(ms|s)$/.exec(raw.trim());
  if (!match) return undefined;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return undefined;
  return match[2] === 's' ? value * 1000 : value;
}

function splitSuiteLabel(full: string): { label: string; suitePath: string[] } {
  const parts = full
    .split(' > ')
    .map((part) => part.trim())
    .filter(Boolean);
  const label = parts.pop() ?? full.trim();
  return { label, suitePath: parts };
}

function resultKey(result: ObservedTestResult): string {
  return `${result.path ?? ''}\u0000${result.suitePath.join(' > ')}\u0000${result.label}`;
}

/** Detect the runner from output shape; explicit runner always wins. */
export function detectTestRunner(text: string): TestRunner | 'unknown' {
  const clean = stripAnsi(text);
  if (/^TAP version \d+/m.test(clean) || /^(?:not )?ok \d+ - /m.test(clean)) return 'node';
  if (/^\((?:pass|fail|skip)\) /m.test(clean)) return 'bun';
  if (/^(?:PASS|FAIL) /m.test(clean) || /^Tests:\s/m.test(clean)) return 'jest';
  if (/Test Files\s/m.test(clean) || /^\s*[✓×↓] /m.test(clean)) return 'vitest';
  return 'unknown';
}

const BUN_RESULT_RE = /^\((pass|fail|skip)\) (.+?)(?: \[([\d.]+(?:ms|s))\])?$/;
const BUN_SUMMARY_RE = /^\s*(\d+) (pass|fail|skip)\b/;
const BUN_RAN_RE = /^Ran (\d+) tests?\b/;

function parseBun(lines: string[]): {
  results: ObservedTestResult[];
  summary: TestRunSummary | null;
} {
  const results: ObservedTestResult[] = [];
  const summary: TestRunSummary = { passed: 0, failed: 0, skipped: 0 };
  let sawSummary = false;
  let current: ObservedTestResult | null = null;
  for (const line of lines) {
    const result = BUN_RESULT_RE.exec(line);
    if (result) {
      const status: ObservedStatus =
        result[1] === 'pass' ? 'passed' : result[1] === 'fail' ? 'failed' : 'skipped';
      current = {
        ...splitSuiteLabel(result[2] ?? ''),
        status,
        durationMs: parseDurationMs(result[3]),
      };
      results.push(current);
      continue;
    }
    const count = BUN_SUMMARY_RE.exec(line);
    if (count) {
      sawSummary = true;
      const n = Number(count[1]);
      if (count[2] === 'pass') summary.passed = n;
      else if (count[2] === 'fail') summary.failed = n;
      else summary.skipped = n;
      current = null;
      continue;
    }
    const ran = BUN_RAN_RE.exec(line);
    if (ran) {
      summary.total = Number(ran[1]);
      current = null;
      continue;
    }
    // Indented detail under a failure is its message; anything else ends it.
    if (current?.status === 'failed' && /^\s+\S/.test(line)) {
      current.message = current.message ? `${current.message}\n${line.trim()}` : line.trim();
    } else if (line.trim() === '') {
      current = null;
    }
  }
  return { results, summary: sawSummary ? summary : null };
}

const CHECK_RESULT_RE =
  /^\s*([✓✔×✕✗↓○])\s+(.+?)(?:\s+\(([\d.]+\s*(?:ms|s))\))?(?:\s+([\d.]+(?:ms|s)))?$/;
const FILE_LINE_RE = /^\s*[✓×]\s+(\S+\.(?:test|spec)\.[cm]?[jt]sx?)\s+\(\d+ tests?\)/;

function checkStatus(glyph: string): ObservedStatus {
  if (glyph === '✓' || glyph === '✔') return 'passed';
  if (glyph === '↓' || glyph === '○') return 'skipped';
  return 'failed';
}

function parseCheckStyle(
  lines: string[],
  runner: 'vitest' | 'jest',
): { results: ObservedTestResult[]; summary: TestRunSummary | null } {
  const results: ObservedTestResult[] = [];
  let summary: TestRunSummary | null = null;
  let currentPath: string | undefined;
  let current: ObservedTestResult | null = null;
  for (const line of lines) {
    const fileLine = FILE_LINE_RE.exec(line);
    if (fileLine) {
      currentPath = fileLine[1];
      current = null;
      continue;
    }
    const jestFile = /^(PASS|FAIL) (\S+)/.exec(line);
    if (jestFile) {
      currentPath = jestFile[2];
      current = null;
      continue;
    }
    const vitestSummary = /^\s*Tests\s+(.+)$/.exec(line);
    if (runner === 'vitest' && vitestSummary) {
      summary = parseCountSummary(vitestSummary[1] ?? '');
      current = null;
      continue;
    }
    const jestSummary = /^Tests:\s+(.+)$/.exec(line);
    if (runner === 'jest' && jestSummary) {
      summary = parseCountSummary(jestSummary[1] ?? '');
      current = null;
      continue;
    }
    const check = CHECK_RESULT_RE.exec(line);
    if (check && !/\(\d+ tests?\)/.test(line)) {
      const rawLabel = (check[2] ?? '').replace(/^skipped\s+/i, '');
      current = {
        ...splitSuiteLabel(rawLabel),
        path: currentPath,
        status: checkStatus(check[1] ?? ''),
        durationMs: parseDurationMs(check[3] ?? check[4]),
      };
      results.push(current);
      continue;
    }
    if (current?.status === 'failed' && /^\s{2,}\S/.test(line) && !/^\s*[✓×↓○]/.test(line)) {
      const text = line.trim();
      if (!/^(Test Files|Tests|Snapshots|Time|Duration)\b/.test(text)) {
        current.message = current.message ? `${current.message}\n${text}` : text;
      }
    }
  }
  return { results, summary };
}

/** `2 passed | 1 failed | 1 skipped (4)` and jest's comma form. */
function parseCountSummary(text: string): TestRunSummary {
  const grab = (word: string): number => {
    const match = new RegExp(`(\\d+) ${word}`).exec(text);
    return match ? Number(match[1]) : 0;
  };
  const total = /\((\d+)\)/.exec(text) ?? /(\d+) total/.exec(text);
  return {
    passed: grab('passed'),
    failed: grab('failed'),
    skipped: grab('skipped'),
    total: total ? Number(total[1]) : undefined,
  };
}

const TAP_RESULT_RE = /^(not )?ok (\d+) - (.+?)(?:\s+#\s*(SKIP|TODO)\b.*)?$/i;

function tapStatus(match: RegExpExecArray): ObservedStatus {
  if (match[4]) return 'skipped';
  return match[1] ? 'failed' : 'passed';
}

function assignTapCount(summary: TestRunSummary, word: string, value: number): void {
  if (word === 'pass') summary.passed = value;
  else if (word === 'fail') summary.failed = value;
  else if (word === 'skipped') summary.skipped = value;
}

function applyTapDetail(current: ObservedTestResult, line: string): void {
  const duration = /^\s+duration_ms:\s*([\d.]+)/.exec(line);
  if (duration) current.durationMs = Number(duration[1]);
  const error = /^\s+(?:error|message):\s*'?(.+?)'?$/.exec(line);
  if (error && current.status === 'failed') current.message = error[1];
}

function parseTap(lines: string[]): {
  results: ObservedTestResult[];
  summary: TestRunSummary | null;
} {
  const results: ObservedTestResult[] = [];
  const summary: TestRunSummary = { passed: 0, failed: 0, skipped: 0 };
  let sawSummary = false;
  let current: ObservedTestResult | null = null;
  for (const line of lines) {
    const result = TAP_RESULT_RE.exec(line);
    if (result) {
      current = { ...splitSuiteLabel(result[3] ?? ''), status: tapStatus(result) };
      results.push(current);
      continue;
    }
    const plan = /^1\.\.(\d+)$/.exec(line);
    if (plan) {
      summary.total = Number(plan[1]);
      current = null;
      continue;
    }
    const count = /^# (pass|fail|skipped|cancelled) (\d+)$/.exec(line);
    if (count) {
      sawSummary = true;
      assignTapCount(summary, count[1] ?? '', Number(count[2]));
      current = null;
      continue;
    }
    if (current) applyTapDetail(current, line);
  }
  return { results, summary: sawSummary || summary.total !== undefined ? summary : null };
}

/**
 * Parse one run's output. Duplicate results for the same test (a
 * re-run inside one output) keep the last observation and are named.
 */
export function parseTestRunOutput(text: string, runner?: TestRunner): ParsedTestRun {
  const clean = stripAnsi(text);
  if (clean.trim() === '') {
    return {
      runner: runner ?? 'unknown',
      results: [],
      summary: null,
      issues: [{ code: 'empty-output', message: 'test run produced no output' }],
    };
  }
  const detected = runner ?? detectTestRunner(clean);
  if (detected === 'unknown') {
    return {
      runner: 'unknown',
      results: [],
      summary: null,
      issues: [
        {
          code: 'unrecognised-output',
          message: 'output matches no known runner (bun, vitest, jest, node TAP); nothing applied',
        },
      ],
    };
  }
  const lines = clean.split('\n');
  const parsed =
    detected === 'bun'
      ? parseBun(lines)
      : detected === 'node'
        ? parseTap(lines)
        : parseCheckStyle(lines, detected);
  const issues: TestResultIssue[] = [];
  const byKey = new Map<string, ObservedTestResult>();
  for (const result of parsed.results) {
    const key = resultKey(result);
    if (byKey.has(key)) {
      issues.push({
        code: 'duplicate-result',
        message: `duplicate result for "${result.label}"; last observation wins`,
        label: result.label,
      });
    }
    byKey.set(key, result);
  }
  const results = [...byKey.values()];
  if (results.length === 0) {
    issues.push({
      code: 'no-results',
      message: `${detected} output contained no per-test results`,
    });
  }
  return { runner: detected, results, summary: parsed.summary, issues };
}

export function countObserved(results: readonly ObservedTestResult[]): TestRunSummary {
  const counts: TestRunSummary = { passed: 0, failed: 0, skipped: 0, total: results.length };
  for (const result of results) counts[result.status] += 1;
  return counts;
}

/**
 * Reconcile parsed results against the runner summary and exit code.
 * Per-test lines are the evidence; disagreements are named issues.
 */
export function reconcileTestRun(run: ParsedTestRun, exitCode?: number): TestResultIssue[] {
  const issues: TestResultIssue[] = [];
  const counts = countObserved(run.results);
  if (run.summary) {
    for (const status of ['passed', 'failed', 'skipped'] as const) {
      if (run.summary[status] !== counts[status]) {
        issues.push({
          code: 'summary-mismatch',
          message: `runner summary says ${run.summary[status]} ${status}, parsed ${counts[status]} per-test lines`,
        });
      }
    }
    if (run.summary.total !== undefined && run.summary.total !== counts.total) {
      issues.push({
        code: 'summary-mismatch',
        message: `runner summary total ${run.summary.total}, parsed ${counts.total} per-test lines`,
      });
    }
  }
  if (exitCode !== undefined) {
    if (exitCode === 0 && counts.failed > 0) {
      issues.push({
        code: 'exit-code-mismatch',
        message: `exit code 0 but ${counts.failed} parsed failure(s)`,
      });
    }
    if (exitCode !== 0 && counts.failed === 0 && run.results.length > 0) {
      issues.push({
        code: 'exit-code-mismatch',
        message: `exit code ${exitCode} but no parsed failures; failure may be outside tests (build/collection)`,
      });
    }
  }
  return issues;
}

interface TreeCandidate {
  node: TestNode;
  suiteLabels: string[];
}

function collectTests(nodes: readonly TestNode[], suites: string[], out: TreeCandidate[]): void {
  for (const node of nodes) {
    if (node.kind === 'test') out.push({ node, suiteLabels: suites });
    else collectTests(node.children, node.kind === 'suite' ? [...suites, node.label] : suites, out);
  }
}

function pathMatches(nodePath: string, resultPath: string): boolean {
  const a = nodePath.replaceAll('\\', '/');
  const b = resultPath.replaceAll('\\', '/');
  return a === b || a.endsWith(`/${b}`) || b.endsWith(`/${a}`);
}

export interface ApplyResultsOutcome {
  nodes: TestNode[];
  applied: number;
  issues: TestResultIssue[];
}

/**
 * Land observed results on the Testing tree. Matching is by label,
 * narrowed by result path and suite path when present; an ambiguous
 * or unmatched result is named and left unapplied, and tests the run
 * never mentioned keep their previous status (never invented).
 */
export function applyResultsToTree(
  nodes: readonly TestNode[],
  results: readonly ObservedTestResult[],
): ApplyResultsOutcome {
  const candidates: TreeCandidate[] = [];
  collectTests(nodes, [], candidates);
  const issues: TestResultIssue[] = [];
  const byNodeId = new Map<string, ObservedTestResult>();
  for (const result of results) {
    let matches = candidates.filter((candidate) => candidate.node.label === result.label);
    if (result.path) {
      const narrowed = matches.filter((candidate) =>
        pathMatches(candidate.node.path, result.path ?? ''),
      );
      if (narrowed.length > 0) matches = narrowed;
    }
    if (result.suitePath.length > 0) {
      const narrowed = matches.filter((candidate) =>
        result.suitePath.every((suite) => candidate.suiteLabels.includes(suite)),
      );
      if (narrowed.length > 0) matches = narrowed;
    }
    if (matches.length === 0) {
      issues.push({
        code: 'unmatched-result',
        message: `result "${result.label}" matches no test in the tree; not applied`,
        label: result.label,
      });
      continue;
    }
    if (matches.length > 1) {
      issues.push({
        code: 'ambiguous-match',
        message: `result "${result.label}" matches ${matches.length} tests and path/suite do not disambiguate; not applied`,
        label: result.label,
      });
      continue;
    }
    const match = matches[0];
    if (match) byNodeId.set(match.node.id, result);
  }
  const apply = (node: TestNode): TestNode => {
    const result = byNodeId.get(node.id);
    const children = node.children.map(apply);
    if (!result) return children === node.children ? node : { ...node, children };
    const durationMs = result.durationMs ?? node.durationMs;
    const message = result.message ?? node.message;
    return {
      ...node,
      children,
      status: result.status,
      ...(durationMs !== undefined ? { durationMs } : {}),
      ...(message !== undefined ? { message } : {}),
    };
  };
  return { nodes: nodes.map(apply), applied: byNodeId.size, issues };
}

export type RunComparison =
  'stable-pass' | 'stable-fail' | 'fixed' | 'regressed' | 'new' | 'gone' | 'skipped';

export interface ComparedTest {
  label: string;
  suitePath: string[];
  path?: string | undefined;
  before?: ObservedStatus | undefined;
  after?: ObservedStatus | undefined;
  comparison: RunComparison;
}

/** Classify each test between two runs: fixed, regressed, flaky-stable… */
export function compareTestRuns(
  before: readonly ObservedTestResult[],
  after: readonly ObservedTestResult[],
): ComparedTest[] {
  const beforeByKey = new Map(before.map((result) => [resultKey(result), result]));
  const afterByKey = new Map(after.map((result) => [resultKey(result), result]));
  const keys = [...new Set([...beforeByKey.keys(), ...afterByKey.keys()])];
  return keys.map((key) => {
    const b = beforeByKey.get(key);
    const a = afterByKey.get(key);
    const base = a ?? b;
    let comparison: RunComparison;
    if (!b && a) comparison = 'new';
    else if (b && !a) comparison = 'gone';
    else if (a?.status === 'skipped' || b?.status === 'skipped') comparison = 'skipped';
    else if (b?.status === 'failed' && a?.status === 'passed') comparison = 'fixed';
    else if (b?.status === 'passed' && a?.status === 'failed') comparison = 'regressed';
    else comparison = a?.status === 'failed' ? 'stable-fail' : 'stable-pass';
    return {
      label: base?.label ?? key,
      suitePath: base?.suitePath ?? [],
      path: base?.path,
      before: b?.status,
      after: a?.status,
      comparison,
    };
  });
}

export interface MergedTestResult extends ObservedTestResult {
  attempts: number;
  /** Passed and failed across the merged runs — VS Code flaky marker. */
  flaky: boolean;
}

/** Merge sequential runs (retries): last status wins, flakiness kept. */
export function mergeTestRuns(
  runs: readonly (readonly ObservedTestResult[])[],
): MergedTestResult[] {
  const merged = new Map<string, MergedTestResult & { seen: Set<ObservedStatus> }>();
  for (const run of runs) {
    for (const result of run) {
      const key = resultKey(result);
      const existing = merged.get(key);
      if (existing) {
        existing.attempts += 1;
        existing.seen.add(result.status);
        existing.status = result.status;
        existing.durationMs = result.durationMs ?? existing.durationMs;
        existing.message = result.message ?? existing.message;
        existing.flaky = existing.seen.has('passed') && existing.seen.has('failed');
      } else {
        merged.set(key, { ...result, attempts: 1, flaky: false, seen: new Set([result.status]) });
      }
    }
  }
  return [...merged.values()].map(({ seen: _seen, ...rest }) => rest);
}

/** Labels to re-run: exactly the observed failures, tree order kept. */
export function rerunFailedLabels(results: readonly ObservedTestResult[]): string[] {
  return results.filter((result) => result.status === 'failed').map((result) => result.label);
}

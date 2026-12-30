/**
 * VS Code Testing view (§13) — pure models.
 *
 * Discovery parses `describe/it/test(...)` declarations out of workspace
 * search matches; run/debug/profile build a shell command for the chosen
 * runner (sent to the integrated terminal by the panel). Status, coverage,
 * assertion-diff and gutter models are pure so editor decorations and a
 * future result parser consume the same shapes. Nothing here invents
 * pass/fail state: statuses only come from observed results fed in.
 */

export type TestStatus = 'passed' | 'failed' | 'skipped' | 'running' | 'queued' | 'unknown';
export type TestNodeKind = 'file' | 'suite' | 'test';
export type TestRunner = 'bun' | 'vitest' | 'jest' | 'node';
export type TestRunMode = 'run' | 'debug' | 'profile';

export interface TestNode {
  id: string;
  kind: TestNodeKind;
  label: string;
  path: string;
  line: number | null;
  status: TestStatus;
  durationMs?: number;
  message?: string;
  children: TestNode[];
}

export interface TestDeclarationMatch {
  path: string;
  line: number | null;
  preview: string;
}

/** Regex sent to files.search for discovery (ripgrep syntax). */
export const TEST_DISCOVERY_QUERY = String.raw`\b(describe|it|test)(\.\w+)?\s*\(`;

const TEST_FILE_RE =
  /(^|\/)(__tests__\/.*|[^\s/]+\.(test|spec)\.[cm]?[jt]sx?|test_[^\s/]+\.py|[^\s/]+_test\.(go|py|rb))$/;

export function isTestFilePath(path: string): boolean {
  return TEST_FILE_RE.test(path.replaceAll('\\', '/'));
}

const DECL_RE =
  /\b(describe|it|test)(\.(skip|todo|only|concurrent|each))?\s*\(\s*(['"`])((?:\\.|(?!\4).)*)\4/;

/**
 * Build file > suite > test tree from search matches. A `describe` opens
 * a suite; following tests in the same file nest under it until the next
 * describe (source order is the only signal search matches carry).
 */
export function parseTestDeclarations(matches: readonly TestDeclarationMatch[]): TestNode[] {
  const files = new Map<string, TestNode>();
  const openSuite = new Map<string, TestNode>();
  const sorted = [...matches]
    .filter((m) => m.line !== null && isTestFilePath(m.path))
    .sort((a, b) => a.path.localeCompare(b.path) || (a.line ?? 0) - (b.line ?? 0));
  for (const match of sorted) {
    const decl = DECL_RE.exec(match.preview);
    if (!decl) continue;
    const [, keyword, , modifier, , label = ''] = decl;
    let file = files.get(match.path);
    if (!file) {
      file = {
        id: `file:${match.path}`,
        kind: 'file',
        label: match.path.split('/').pop() ?? match.path,
        path: match.path,
        line: null,
        status: 'unknown',
        children: [],
      };
      files.set(match.path, file);
    }
    const skipped = modifier === 'skip' || modifier === 'todo';
    const node: TestNode = {
      id: `${match.path}:${match.line}:${label}`,
      kind: keyword === 'describe' ? 'suite' : 'test',
      label,
      path: match.path,
      line: match.line,
      status: skipped ? 'skipped' : 'unknown',
      children: [],
    };
    if (node.kind === 'suite') {
      file.children.push(node);
      openSuite.set(match.path, node);
    } else {
      (openSuite.get(match.path) ?? file).children.push(node);
    }
  }
  return [...files.values()];
}

/** Worst-of rollup: failed > running > queued > unknown > skipped > passed. */
const STATUS_RANK: Record<TestStatus, number> = {
  failed: 5,
  running: 4,
  queued: 3,
  unknown: 2,
  skipped: 1,
  passed: 0,
};

export function rollupStatus(node: TestNode): TestStatus {
  if (node.children.length === 0) return node.status;
  let worst: TestStatus = 'passed';
  for (const child of node.children) {
    const status = rollupStatus(child);
    if (STATUS_RANK[status] > STATUS_RANK[worst]) worst = status;
  }
  return worst;
}

export function countByStatus(nodes: readonly TestNode[]): Record<TestStatus, number> {
  const counts: Record<TestStatus, number> = {
    passed: 0,
    failed: 0,
    skipped: 0,
    running: 0,
    queued: 0,
    unknown: 0,
  };
  const walk = (node: TestNode) => {
    if (node.kind === 'test') counts[node.status] += 1;
    node.children.forEach(walk);
  };
  nodes.forEach(walk);
  return counts;
}

/**
 * VS Code-style filter: free text plus `@failed @passed @skipped
 * @running` status tokens. Ancestors of a match are kept.
 */
export function filterTestTree(nodes: readonly TestNode[], query: string): TestNode[] {
  const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [...nodes];
  const statuses = tokens
    .filter((t) => t.startsWith('@'))
    .map((t) => t.slice(1))
    .filter((t): t is TestStatus => t in STATUS_RANK);
  const text = tokens.filter((t) => !t.startsWith('@')).join(' ');
  const keep = (node: TestNode): TestNode | null => {
    const children = node.children.map(keep).filter((child): child is TestNode => child !== null);
    const selfMatches =
      (statuses.length === 0 || statuses.includes(rollupStatus(node))) &&
      (text === '' ||
        node.label.toLowerCase().includes(text) ||
        node.path.toLowerCase().includes(text));
    if (children.length > 0) return { ...node, children };
    return selfMatches && node.kind !== 'file' ? node : null;
  };
  return nodes.map(keep).filter((node): node is TestNode => node !== null);
}

function shellQuote(value: string): string {
  return /^[A-Za-z0-9_@%+=:,./-]+$/.test(value)
    ? value
    : `'${value.replaceAll("'", String.raw`'\''`)}'`;
}

const RUNNER_BASE: Record<TestRunner, string[]> = {
  bun: ['bun', 'test'],
  vitest: ['bunx', 'vitest', 'run'],
  jest: ['bunx', 'jest'],
  node: ['node', '--test'],
};

const MODE_FLAGS: Record<TestRunner, Record<TestRunMode, string[]>> = {
  bun: { run: [], debug: ['--inspect-brk'], profile: ['--coverage'] },
  vitest: { run: [], debug: ['--inspect-brk', '--no-file-parallelism'], profile: ['--coverage'] },
  jest: { run: [], debug: ['--runInBand'], profile: ['--coverage'] },
  node: { run: [], debug: ['--inspect-brk'], profile: ['--experimental-test-coverage'] },
};

/** Command for one node (file/suite/test) or the whole workspace. */
export function buildTestCommand(options: {
  runner: TestRunner;
  mode: TestRunMode;
  path?: string;
  name?: string;
  extraArgs?: string;
}): string {
  const parts = [...RUNNER_BASE[options.runner], ...MODE_FLAGS[options.runner][options.mode]];
  if (options.path) {
    // Bun treats a bare `.dev/...` filter as a name pattern and matches
    // nothing; a `./` prefix makes it a path.
    const path =
      options.runner === 'bun' && options.path.startsWith('.') && !options.path.startsWith('./')
        ? `./${options.path}`
        : options.path;
    parts.push(shellQuote(path));
  }
  if (options.name) {
    if (options.runner === 'bun') parts.push('--test-name-pattern', shellQuote(options.name));
    else if (options.runner === 'node') parts.push('--test-name-pattern', shellQuote(options.name));
    else parts.push('-t', shellQuote(options.name));
  }
  const extra = (options.extraArgs ?? '').trim();
  if (extra) parts.push(extra);
  return parts.join(' ');
}

export interface CoverageMetric {
  covered: number;
  total: number;
}

export function coverageSummary(metrics: Record<string, CoverageMetric>): {
  percent: number;
  band: 'high' | 'medium' | 'low' | 'none';
  perMetric: Record<string, number>;
} {
  const perMetric: Record<string, number> = {};
  let covered = 0;
  let total = 0;
  for (const [name, metric] of Object.entries(metrics)) {
    perMetric[name] = metric.total > 0 ? (metric.covered / metric.total) * 100 : 100;
    covered += metric.covered;
    total += metric.total;
  }
  const percent = total > 0 ? (covered / total) * 100 : 0;
  const band = total === 0 ? 'none' : percent >= 80 ? 'high' : percent >= 50 ? 'medium' : 'low';
  return { percent, band, perMetric };
}

export interface DiffRow {
  kind: 'same' | 'expected' | 'actual';
  text: string;
}

/** Line diff for assertion failures (expected vs actual), LCS-based. */
export function assertionDiff(expected: string, actual: string): DiffRow[] {
  const a = expected.split('\n');
  const b = actual.split('\n');
  const lcs: number[][] = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0),
  );
  for (let i = a.length - 1; i >= 0; i -= 1)
    for (let j = b.length - 1; j >= 0; j -= 1)
      lcs[i]![j] =
        a[i] === b[j]
          ? ((lcs[i + 1] ?? [])[j + 1] ?? 0) + 1
          : Math.max((lcs[i + 1] ?? [])[j] ?? 0, (lcs[i] ?? [])[j + 1] ?? 0);
  const rows: DiffRow[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      rows.push({ kind: 'same', text: a[i] ?? '' });
      i += 1;
      j += 1;
    } else if (((lcs[i + 1] ?? [])[j] ?? 0) >= ((lcs[i] ?? [])[j + 1] ?? 0)) {
      rows.push({ kind: 'expected', text: a[i] ?? '' });
      i += 1;
    } else {
      rows.push({ kind: 'actual', text: b[j] ?? '' });
      j += 1;
    }
  }
  for (; i < a.length; i += 1) rows.push({ kind: 'expected', text: a[i] ?? '' });
  for (; j < b.length; j += 1) rows.push({ kind: 'actual', text: b[j] ?? '' });
  return rows;
}

/** Gutter decoration for a test line (editor consumes this model). */
export function gutterDecoration(status: TestStatus): {
  icon: 'run' | 'passed' | 'failed' | 'skipped' | 'running';
  className: string;
} {
  switch (status) {
    case 'passed':
      return { icon: 'passed', className: 'text-success' };
    case 'failed':
      return { icon: 'failed', className: 'text-destructive' };
    case 'skipped':
      return { icon: 'skipped', className: 'text-muted-foreground' };
    case 'running':
    case 'queued':
      return { icon: 'running', className: 'text-warning' };
    default:
      return { icon: 'run', className: 'text-muted-foreground' };
  }
}

/** Inline result text shown beside a test/suite row (VS Code peek style). */
export function inlineResultText(node: TestNode, showDurations = true): string {
  if (node.status === 'unknown' && node.children.length === 0) return '';
  const parts: string[] = [];
  const status = rollupStatus(node);
  if (status !== 'unknown') parts.push(status);
  const message = node.message?.split('\n')[0]?.trim();
  if (message) parts.push(message);
  if (showDurations && node.durationMs !== undefined) parts.push(`${node.durationMs}ms`);
  return parts.join(' \u00b7 ');
}

export interface TestGutterMarker {
  line: number;
  nodeId: string;
  label: string;
  status: TestStatus;
  icon: ReturnType<typeof gutterDecoration>['icon'];
  className: string;
  inlineText: string;
}

/**
 * Gutter markers for one file: one marker per declaration line, worst
 * status wins when a suite and a test share a line. Editor decorations
 * and the Testing tree consume the same model.
 */
export function gutterMarkersForFile(nodes: readonly TestNode[], path: string): TestGutterMarker[] {
  const byLine = new Map<number, TestGutterMarker>();
  const walk = (node: TestNode) => {
    if (node.path === path && node.line !== null && node.kind !== 'file') {
      const status = rollupStatus(node);
      const existing = byLine.get(node.line);
      if (!existing || STATUS_RANK[status] > STATUS_RANK[existing.status]) {
        const decoration = gutterDecoration(status);
        byLine.set(node.line, {
          line: node.line,
          nodeId: node.id,
          label: node.label,
          status,
          icon: decoration.icon,
          className: decoration.className,
          inlineText: inlineResultText(node),
        });
      }
    }
    node.children.forEach(walk);
  };
  nodes.forEach(walk);
  return [...byLine.values()].sort((a, b) => a.line - b.line);
}

export interface TestOutputLine {
  id: string;
  level: 'command' | 'passed' | 'failed' | 'skipped' | 'info';
  text: string;
}

/** Output-panel lines: last command, one line per observed test, summary. */
export function buildTestOutputLines(
  nodes: readonly TestNode[],
  command?: string,
): TestOutputLine[] {
  const lines: TestOutputLine[] = [];
  if (command) lines.push({ id: 'command', level: 'command', text: `$ ${command}` });
  const glyph: Record<TestStatus, string> = {
    passed: '\u2713',
    failed: '\u2717',
    skipped: '\u25cb',
    running: '\u2026',
    queued: '\u2026',
    unknown: '\u00b7',
  };
  const walk = (node: TestNode) => {
    if (node.kind === 'test') {
      const level =
        node.status === 'passed' || node.status === 'failed' || node.status === 'skipped'
          ? node.status
          : 'info';
      const where = node.line !== null ? `${node.path}:${node.line}` : node.path;
      const inline = inlineResultText(node);
      lines.push({
        id: node.id,
        level,
        text: `${glyph[node.status]} ${node.label} (${where})${inline ? ` \u2014 ${inline}` : ''}`,
      });
    }
    node.children.forEach(walk);
  };
  nodes.forEach(walk);
  const counts = countByStatus(nodes);
  lines.push({
    id: 'summary',
    level: counts.failed > 0 ? 'failed' : 'info',
    text: `passed ${counts.passed} \u00b7 failed ${counts.failed} \u00b7 skipped ${counts.skipped} \u00b7 unknown ${counts.unknown}`,
  });
  return lines;
}

export function shouldContinuousRun(options: {
  enabled: boolean;
  changedPath: string;
  now: number;
  lastRunAt: number;
  debounceMs: number;
}): boolean {
  if (!options.enabled) return false;
  if (!isTestFilePath(options.changedPath)) return false;
  return options.now - options.lastRunAt >= options.debounceMs;
}

export interface TestingPrefs {
  runner: TestRunner;
  extraArgs: string;
  continuousRun: boolean;
  debounceMs: number;
  sortBy: 'path' | 'status';
  showDurations: boolean;
  showInlineResults: boolean;
  showOutputPanel: boolean;
  indentPx: number;
}

export const DEFAULT_TESTING_PREFS: TestingPrefs = {
  runner: 'bun',
  extraArgs: '',
  continuousRun: false,
  debounceMs: 1000,
  sortBy: 'path',
  showDurations: true,
  showInlineResults: true,
  showOutputPanel: true,
  indentPx: 14,
};

const clamp = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value)))
    : fallback;

export function normalizeTestingPrefs(raw: unknown): TestingPrefs {
  const input = (raw ?? {}) as Partial<TestingPrefs>;
  return {
    runner: (['bun', 'vitest', 'jest', 'node'] as const).includes(input.runner as TestRunner)
      ? (input.runner as TestRunner)
      : DEFAULT_TESTING_PREFS.runner,
    extraArgs: typeof input.extraArgs === 'string' ? input.extraArgs.slice(0, 500) : '',
    continuousRun: input.continuousRun === true,
    debounceMs: clamp(input.debounceMs, 100, 10_000, DEFAULT_TESTING_PREFS.debounceMs),
    sortBy: input.sortBy === 'status' ? 'status' : 'path',
    showDurations: input.showDurations !== false,
    showInlineResults: input.showInlineResults !== false,
    showOutputPanel: input.showOutputPanel !== false,
    indentPx: clamp(input.indentPx, 8, 32, DEFAULT_TESTING_PREFS.indentPx),
  };
}

export function sortTestTree(
  nodes: readonly TestNode[],
  sortBy: TestingPrefs['sortBy'],
): TestNode[] {
  const sorted = [...nodes].sort((a, b) =>
    sortBy === 'status'
      ? STATUS_RANK[rollupStatus(b)] - STATUS_RANK[rollupStatus(a)] || a.path.localeCompare(b.path)
      : a.path.localeCompare(b.path) || (a.line ?? 0) - (b.line ?? 0),
  );
  return sorted.map((node) => ({ ...node, children: sortTestTree(node.children, sortBy) }));
}

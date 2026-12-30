/**
 * VS Code task problem matchers (§21 Tasks, §20 Tasks integration) —
 * pure engine. A matcher turns task output lines (the output of a
 * `preLaunchTask`, build/test task, or background watch task) into
 * Problems-panel entries: named validation of the tasks.json shape,
 * the built-in `$tsc`/`$gcc`/… catalogue, single- and multi-line
 * pattern matching with `loop`, `fileLocation` resolution, and the
 * background `beginsPattern`/`endsPattern` watch cycle (a new cycle
 * replaces the previous cycle's problems, exactly like VS Code
 * clearing a watch task's diagnostics on recompile). Nothing here
 * invents problems: every entry comes from a line that matched.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export type ProblemSeverity = 'error' | 'warning' | 'information';

export interface ProblemPattern {
  regexp: string;
  file: number;
  location?: number;
  line?: number;
  column?: number;
  endLine?: number;
  endColumn?: number;
  severity?: number;
  code?: number;
  message: number;
  loop?: boolean;
}

export interface BackgroundPattern {
  activeOnStart?: boolean;
  beginsPattern: string;
  endsPattern: string;
}

export type FileLocation = 'absolute' | 'relative' | readonly ['relative', string];

export interface ProblemMatcher {
  owner: string;
  source?: string;
  severity?: ProblemSeverity;
  fileLocation?: FileLocation;
  pattern: ProblemPattern | readonly ProblemPattern[];
  background?: BackgroundPattern;
}

export interface Problem {
  owner: string;
  source: string;
  file: string;
  line: number;
  column: number;
  endLine: number;
  endColumn: number;
  severity: ProblemSeverity;
  code: string | null;
  message: string;
}

export interface MatcherResolution {
  matchers: ProblemMatcher[];
  issues: string[];
}

const SEVERITIES: readonly ProblemSeverity[] = ['error', 'warning', 'information'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function compile(source: string): RegExp | null {
  try {
    return new RegExp(source);
  } catch (error) {
    ignoreCaughtError(
      'compile problem matcher regexp',
      error,
      'an uncompilable matcher regexp resolves to null and is named as an issue by the caller',
    );
    return null;
  }
}

/** Number of capture groups in a regexp source, or -1 when it does not compile. */
export function captureGroupCount(source: string): number {
  if (!compile(source)) return -1;
  const probe = new RegExp(`${source}|`).exec('');
  return probe ? probe.length - 1 : -1;
}

function parseSeverity(raw: unknown): ProblemSeverity | null {
  if (raw === 'error' || raw === 'warning') return raw;
  if (raw === 'info' || raw === 'information') return 'information';
  return null;
}

const INDEX_FIELDS = [
  'file',
  'location',
  'line',
  'column',
  'endLine',
  'endColumn',
  'severity',
  'code',
  'message',
] as const;

function parsePattern(
  raw: unknown,
  where: string,
  issues: string[],
  standalone = true,
): ProblemPattern | null {
  if (!isRecord(raw)) {
    issues.push(`${where}: pattern must be an object`);
    return null;
  }
  const regexp = typeof raw.regexp === 'string' ? raw.regexp : '';
  if (!regexp) {
    issues.push(`${where}: pattern.regexp is required`);
    return null;
  }
  const groups = captureGroupCount(regexp);
  if (groups < 0) {
    issues.push(`${where}: pattern.regexp does not compile: ${regexp}`);
    return null;
  }
  const pattern: ProblemPattern = { regexp, file: 0, message: 0 };
  let ok = true;
  for (const field of INDEX_FIELDS) {
    const value = raw[field];
    if (value === undefined) continue;
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > groups) {
      issues.push(`${where}: pattern.${field} must be a capture group index 1..${groups}`);
      ok = false;
      continue;
    }
    pattern[field] = value;
  }
  // In a multi-line pattern array the fields may be spread across the
  // patterns (header captures file, loop lines capture the rest); the
  // union is checked by the caller. A standalone pattern needs them all.
  if (standalone && pattern.file === 0) {
    issues.push(`${where}: pattern.file is required`);
    ok = false;
  }
  if (standalone && pattern.message === 0) {
    issues.push(`${where}: pattern.message is required`);
    ok = false;
  }
  if (standalone && pattern.location === undefined && pattern.line === undefined) {
    issues.push(`${where}: pattern needs location or line`);
    ok = false;
  }
  if (raw.loop !== undefined) {
    if (typeof raw.loop !== 'boolean') {
      issues.push(`${where}: pattern.loop must be a boolean`);
      ok = false;
    } else {
      pattern.loop = raw.loop;
    }
  }
  return ok ? pattern : null;
}

function parseBackground(raw: unknown, where: string, issues: string[]): BackgroundPattern | null {
  if (!isRecord(raw)) {
    issues.push(`${where}: background must be an object`);
    return null;
  }
  const begins = typeof raw.beginsPattern === 'string' ? raw.beginsPattern : '';
  const ends = typeof raw.endsPattern === 'string' ? raw.endsPattern : '';
  let ok = true;
  if (!begins || !compile(begins)) {
    issues.push(`${where}: background.beginsPattern must be a valid regexp`);
    ok = false;
  }
  if (!ends || !compile(ends)) {
    issues.push(`${where}: background.endsPattern must be a valid regexp`);
    ok = false;
  }
  if (raw.activeOnStart !== undefined && typeof raw.activeOnStart !== 'boolean') {
    issues.push(`${where}: background.activeOnStart must be a boolean`);
    ok = false;
  }
  if (!ok) return null;
  return {
    beginsPattern: begins,
    endsPattern: ends,
    ...(raw.activeOnStart === true ? { activeOnStart: true } : {}),
  };
}

function parseFileLocation(
  raw: unknown,
  where: string,
  issues: string[],
): FileLocation | undefined {
  if (raw === undefined) return undefined;
  if (raw === 'absolute' || raw === 'relative') return raw;
  if (
    Array.isArray(raw) &&
    raw.length === 2 &&
    raw[0] === 'relative' &&
    typeof raw[1] === 'string' &&
    raw[1].length > 0
  ) {
    return ['relative', raw[1]];
  }
  issues.push(`${where}: fileLocation must be "absolute", "relative" or ["relative", path]`);
  return undefined;
}

function parseMatcherPattern(
  raw: Record<string, unknown>,
  where: string,
  issues: string[],
): ProblemMatcher['pattern'] | null {
  if (raw.pattern === undefined) {
    issues.push(`${where}: pattern is required`);
    return null;
  }
  if (!Array.isArray(raw.pattern)) return parsePattern(raw.pattern, where, issues);
  if (raw.pattern.length === 0) {
    issues.push(`${where}: pattern array must not be empty`);
    return null;
  }
  const patterns = raw.pattern.map((entry, i) =>
    parsePattern(entry, `${where}.pattern[${i}]`, issues, false),
  );
  if (!patterns.every((entry) => entry !== null)) return null;
  const list = patterns as ProblemPattern[];
  const before = issues.length;
  if (!list.some((entry) => entry.file > 0)) issues.push(`${where}: pattern needs a file capture`);
  if (!list.some((entry) => entry.message > 0))
    issues.push(`${where}: pattern needs a message capture`);
  if (!list.some((entry) => entry.location !== undefined || entry.line !== undefined))
    issues.push(`${where}: pattern needs a location or line capture`);
  return issues.length === before ? list : null;
}

function parseMatcherSeverity(
  raw: Record<string, unknown>,
  where: string,
  issues: string[],
): ProblemSeverity | undefined {
  if (raw.severity === undefined) return undefined;
  const parsed = parseSeverity(raw.severity);
  if (!parsed) issues.push(`${where}: severity must be error, warning or info`);
  return parsed ?? undefined;
}

/** Validate one tasks.json problemMatcher object; fail-closed with named issues. */
export function parseProblemMatcher(
  raw: unknown,
  where = 'problemMatcher',
): { matcher: ProblemMatcher | null; issues: string[] } {
  const issues: string[] = [];
  if (!isRecord(raw)) return { matcher: null, issues: [`${where}: must be an object or "$name"`] };
  const owner = typeof raw.owner === 'string' ? raw.owner.trim() : '';
  if (!owner) issues.push(`${where}: owner is required`);
  const source =
    typeof raw.source === 'string' && raw.source.trim() ? raw.source.trim() : undefined;
  const severity = parseMatcherSeverity(raw, where, issues);
  const fileLocation = parseFileLocation(raw.fileLocation, where, issues);
  const pattern = parseMatcherPattern(raw, where, issues);
  const background =
    raw.background === undefined
      ? undefined
      : (parseBackground(raw.background, where, issues) ?? undefined);
  if (issues.length > 0 || !pattern) return { matcher: null, issues };
  return {
    matcher: {
      owner,
      ...(source ? { source } : {}),
      ...(severity ? { severity } : {}),
      ...(fileLocation ? { fileLocation } : {}),
      pattern,
      ...(background ? { background } : {}),
    },
    issues,
  };
}

const TSC_PATTERN: ProblemPattern = {
  regexp: String.raw`^([^\s].*)\((\d+|\d+,\d+)\):\s*(error|warning|info)\s+(TS\d+)\s*:\s*(.*)$`,
  file: 1,
  location: 2,
  severity: 3,
  code: 4,
  message: 5,
};

/** Built-in matchers VS Code ships, referenced as `"$tsc"` etc. in tasks.json. */
export const BUILTIN_PROBLEM_MATCHERS: Readonly<Record<string, ProblemMatcher>> = {
  $tsc: { owner: 'typescript', source: 'ts', fileLocation: 'relative', pattern: TSC_PATTERN },
  '$tsc-watch': {
    owner: 'typescript',
    source: 'ts',
    fileLocation: 'relative',
    pattern: TSC_PATTERN,
    background: {
      activeOnStart: true,
      beginsPattern: String.raw`^.*File change detected\. Starting incremental compilation\.\.\.`,
      endsPattern: String.raw`^.*Compilation complete\. Watching for file changes\.`,
    },
  },
  $gcc: {
    owner: 'cpp',
    source: 'gcc',
    fileLocation: 'absolute',
    pattern: {
      regexp: String.raw`^((?:[a-zA-Z]:)?[^:]+):(\d+):(\d+):\s+(warning|error):\s+(.*)$`,
      file: 1,
      line: 2,
      column: 3,
      severity: 4,
      message: 5,
    },
  },
  $msCompile: {
    owner: 'msCompile',
    source: 'msCompile',
    fileLocation: 'absolute',
    pattern: {
      regexp: String.raw`^\s*(.*)\((\d+|\d+,\d+)\):\s*(error|warning|info)\s+(\w+\d+)\s*:\s*(.*)$`,
      file: 1,
      location: 2,
      severity: 3,
      code: 4,
      message: 5,
    },
  },
  '$eslint-compact': {
    owner: 'eslint',
    source: 'eslint',
    fileLocation: 'absolute',
    pattern: {
      regexp: String.raw`^(.+): line (\d+), col (\d+), (Error|Warning) - (.*) \((.*)\)$`,
      file: 1,
      line: 2,
      column: 3,
      severity: 4,
      message: 5,
      code: 6,
    },
  },
  $jshint: {
    owner: 'jshint',
    source: 'jshint',
    fileLocation: 'absolute',
    pattern: {
      regexp: String.raw`^(.+): line (\d+), col (\d+), (.*) \((E|W)(\d+)\)\.$`,
      file: 1,
      line: 2,
      column: 3,
      message: 4,
      severity: 5,
      code: 6,
    },
  },
  $lessCompile: {
    owner: 'lessCompile',
    source: 'less',
    fileLocation: 'absolute',
    pattern: {
      regexp: String.raw`^(.+) \[(\d+):(\d+)\]: (.*)$`,
      file: 1,
      line: 2,
      column: 3,
      message: 4,
    },
    severity: 'error',
  },
  $sassCompile: {
    owner: 'sassCompile',
    source: 'sass',
    fileLocation: 'absolute',
    pattern: {
      regexp: String.raw`^Error: (.*) on line (\d+) of (.+)$`,
      message: 1,
      line: 2,
      file: 3,
    },
    severity: 'error',
  },
};

/**
 * Resolve a tasks.json `problemMatcher` value: a `"$name"` built-in, one
 * matcher object, or an array mixing both. Unknown names and invalid
 * objects are named issues and contribute no matcher (fail-closed).
 */
export function resolveProblemMatchers(raw: unknown): MatcherResolution {
  const issues: string[] = [];
  const matchers: ProblemMatcher[] = [];
  const entries = Array.isArray(raw) ? raw : [raw];
  entries.forEach((entry, i) => {
    const where = Array.isArray(raw) ? `problemMatcher[${i}]` : 'problemMatcher';
    if (typeof entry === 'string') {
      const builtin = BUILTIN_PROBLEM_MATCHERS[entry];
      if (builtin) matchers.push(builtin);
      else issues.push(`${where}: unknown built-in problem matcher "${entry}"`);
      return;
    }
    const parsed = parseProblemMatcher(entry, where);
    issues.push(...parsed.issues);
    if (parsed.matcher) matchers.push(parsed.matcher);
  });
  return { matchers, issues };
}

function isAbsolutePath(path: string): boolean {
  return path.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(path) || path.startsWith('\\\\');
}

function joinPath(base: string, rest: string): string {
  const cleanBase = base.replace(/[\\/]+$/, '');
  const cleanRest = rest.replace(/^\.[\\/]/, '');
  return cleanBase ? `${cleanBase}/${cleanRest}` : cleanRest;
}

/** Apply a matcher's fileLocation to a captured file path. */
export function resolveProblemFile(
  file: string,
  fileLocation: FileLocation | undefined,
  cwd: string,
): string {
  const trimmed = file.trim();
  if (isAbsolutePath(trimmed)) return trimmed;
  if (Array.isArray(fileLocation)) return joinPath(fileLocation[1], trimmed);
  if (fileLocation === 'absolute') return trimmed;
  return cwd ? joinPath(cwd, trimmed) : trimmed;
}

function group(match: RegExpExecArray, index: number | undefined): string | undefined {
  if (index === undefined || index === 0) return undefined;
  return match[index];
}

function toPositiveInt(value: string | undefined, fallback: number): number {
  const parsed = value === undefined ? Number.NaN : Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function severityFromGroup(value: string | undefined): ProblemSeverity | null {
  if (!value) return null;
  const lower = value.toLowerCase();
  if (lower === 'error' || lower === 'e') return 'error';
  if (lower === 'warning' || lower === 'warn' || lower === 'w') return 'warning';
  if (lower === 'info' || lower === 'information' || lower === 'hint') return 'information';
  return null;
}

function problemFromMatches(
  matcher: ProblemMatcher,
  patterns: readonly ProblemPattern[],
  matches: readonly RegExpExecArray[],
  cwd: string,
): Problem | null {
  // Fields may be spread over the multi-line patterns; the last pattern
  // that captures a field wins, as in VS Code's multi-line matchers.
  const captured = new Map<keyof ProblemPattern, string>();
  patterns.forEach((pattern, i) => {
    const match = matches[i];
    if (!match) return;
    for (const field of INDEX_FIELDS) {
      const value = group(match, pattern[field]);
      if (value !== undefined && value !== '') captured.set(field, value);
    }
  });
  const file = captured.get('file');
  const message = captured.get('message');
  if (!file || message === undefined) return null;
  let line = toPositiveInt(captured.get('line'), 1);
  let column = toPositiveInt(captured.get('column'), 1);
  const location = captured.get('location');
  if (location) {
    const [locLine, locColumn] = location.split(',');
    line = toPositiveInt(locLine, line);
    column = toPositiveInt(locColumn, column);
  }
  return {
    owner: matcher.owner,
    source: matcher.source ?? matcher.owner,
    file: resolveProblemFile(file, matcher.fileLocation, cwd),
    line,
    column,
    endLine: toPositiveInt(captured.get('endLine'), line),
    endColumn: toPositiveInt(captured.get('endColumn'), column),
    severity: severityFromGroup(captured.get('severity')) ?? matcher.severity ?? 'error',
    code: captured.get('code')?.trim() || null,
    message: message.trim(),
  };
}

export interface ProblemScanResult {
  /** Problems of the latest completed or in-progress cycle. */
  problems: Problem[];
  /** Watch cycles started (background matchers); 1 for plain matchers. */
  cycles: number;
  /** True while a background task is between begins and ends patterns. */
  watching: boolean;
}

/**
 * Scan task output lines with one matcher. Multi-line patterns must
 * match consecutive lines; a final `loop` pattern repeats, emitting one
 * problem per repetition merged with the header captures. With a
 * background pattern, problems collect only inside a watch cycle and a
 * new beginsPattern discards the previous cycle's problems.
 */
interface ScanState {
  watching: boolean;
  cycles: number;
  problems: Problem[];
  pending: RegExpExecArray[];
}

interface ScanContext {
  matcher: ProblemMatcher;
  patterns: readonly ProblemPattern[];
  regexps: readonly (RegExp | null)[];
  begins: RegExp | null;
  ends: RegExp | null;
  cwd: string;
}

function emitProblem(ctx: ScanContext, state: ScanState, matches: RegExpExecArray[]): void {
  const problem = problemFromMatches(ctx.matcher, ctx.patterns, matches, ctx.cwd);
  if (problem) state.problems.push(problem);
}

function feedScanLine(ctx: ScanContext, state: ScanState, line: string): void {
  if (ctx.begins?.test(line)) {
    state.watching = true;
    state.cycles += 1;
    state.problems = [];
    state.pending = [];
    return;
  }
  if (ctx.ends?.test(line)) {
    state.watching = false;
    state.pending = [];
    return;
  }
  if (ctx.matcher.background && !state.watching) return;
  const index = state.pending.length;
  const match = ctx.regexps[index]?.exec(line) ?? null;
  if (match) {
    state.pending.push(match);
    if (index === ctx.patterns.length - 1) {
      emitProblem(ctx, state, state.pending);
      // A looping final pattern keeps the header captures and repeats.
      state.pending = ctx.patterns[index]?.loop ? state.pending.slice(0, -1) : [];
    }
    return;
  }
  // No match at the expected stage: restart, retrying this line as a
  // possible first-pattern match so a header is never swallowed.
  state.pending = [];
  const first = ctx.regexps[0]?.exec(line) ?? null;
  if (!first) return;
  if (ctx.patterns.length === 1) emitProblem(ctx, state, [first]);
  else state.pending = [first];
}

export function scanProblemOutput(
  matcher: ProblemMatcher,
  lines: readonly string[],
  options: { cwd?: string } = {},
): ProblemScanResult {
  const patterns = Array.isArray(matcher.pattern) ? matcher.pattern : [matcher.pattern];
  const ctx: ScanContext = {
    matcher,
    patterns,
    regexps: patterns.map((pattern) => compile(pattern.regexp)),
    begins: matcher.background ? compile(matcher.background.beginsPattern) : null,
    ends: matcher.background ? compile(matcher.background.endsPattern) : null,
    cwd: options.cwd ?? '',
  };
  const watching = matcher.background ? matcher.background.activeOnStart === true : false;
  const state: ScanState = {
    watching,
    cycles: matcher.background ? (watching ? 1 : 0) : 1,
    problems: [],
    pending: [],
  };
  for (const line of lines) feedScanLine(ctx, state, line);
  return { problems: state.problems, cycles: state.cycles, watching: state.watching };
}

/** Scan with several matchers; later matchers replace same-owner problems. */
export function scanWithProblemMatchers(
  matchers: readonly ProblemMatcher[],
  lines: readonly string[],
  options: { cwd?: string } = {},
): Problem[] {
  const byOwner = new Map<string, Problem[]>();
  for (const matcher of matchers) {
    byOwner.set(matcher.owner, scanProblemOutput(matcher, lines, options).problems);
  }
  return [...byOwner.values()].flat();
}

export function dedupeProblems(problems: readonly Problem[]): Problem[] {
  const seen = new Set<string>();
  return problems.filter((problem) => {
    const key = [
      problem.owner,
      problem.file,
      problem.line,
      problem.column,
      problem.severity,
      problem.code ?? '',
      problem.message,
    ].join('\u0000');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const SEVERITY_RANK: Record<ProblemSeverity, number> = {
  error: 0,
  warning: 1,
  information: 2,
};

/** Problems-panel order: severity, then file, then position. */
export function sortProblems(problems: readonly Problem[]): Problem[] {
  return [...problems].sort(
    (a, b) =>
      SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
      a.file.localeCompare(b.file) ||
      a.line - b.line ||
      a.column - b.column ||
      a.message.localeCompare(b.message),
  );
}

export function summarizeProblems(problems: readonly Problem[]): Record<ProblemSeverity, number> {
  const summary: Record<ProblemSeverity, number> = { error: 0, warning: 0, information: 0 };
  for (const problem of problems) summary[problem.severity] += 1;
  return summary;
}

export { SEVERITIES as PROBLEM_SEVERITIES };

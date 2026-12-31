/**
 * Task problem matchers (VS Code parity §21, Tasks): the pure engine
 * that turns task output lines into Problems — built-in matchers
 * (`$tsc`, `$tsc-watch`, `$gcc`, `$msCompile`), custom single- and
 * multi-line `pattern` matchers, and background-task
 * `beginsPattern`/`endsPattern` tracking. Shape-compatible with the
 * `problemMatcher` field of a tasks.json task, so the run-plan and
 * terminal wiring consume resolved matchers and emitted problems
 * without re-parsing. Feeding live terminal output into the Problems
 * view remains wiring work.
 *
 * Fail-closed with named issues: an unknown built-in, an invalid
 * regexp, a capture index outside the pattern, a matcher with no
 * message capture or a background block missing a pattern is
 * reported and yields no matcher, never a match-everything fallback.
 */

export type ProblemSeverity = 'error' | 'warning' | 'info';

export interface ProblemMatcherPattern {
  regexp: string;
  /** 1-based capture-group indices into `regexp`. */
  file?: number | undefined;
  line?: number | undefined;
  column?: number | undefined;
  endLine?: number | undefined;
  endColumn?: number | undefined;
  severity?: number | undefined;
  code?: number | undefined;
  message?: number | undefined;
  /** Last pattern only: repeat it, emitting one problem per match. */
  loop?: boolean | undefined;
}

export interface ProblemMatcherBackground {
  activeOnStart?: boolean | undefined;
  beginsPattern: string | { regexp: string };
  endsPattern: string | { regexp: string };
}

export interface ProblemMatcher {
  owner?: string | undefined;
  source?: string | undefined;
  /** Default severity when the pattern captures none. */
  severity?: ProblemSeverity | undefined;
  fileLocation?: 'absolute' | 'relative' | ['relative', string] | undefined;
  pattern: ProblemMatcherPattern | ProblemMatcherPattern[];
  background?: ProblemMatcherBackground | undefined;
}

/** A tasks.json `problemMatcher` value: name, object, or a mix. */
export type ProblemMatcherSpec = string | ProblemMatcher | (string | ProblemMatcher)[];

export interface TaskProblem {
  file: string;
  /** 1-based; defaults to 1 when the pattern captures no line. */
  line: number;
  /** 1-based; defaults to 1 when the pattern captures no column. */
  column: number;
  endLine?: number | undefined;
  endColumn?: number | undefined;
  severity: ProblemSeverity;
  code?: string | undefined;
  message: string;
  source?: string | undefined;
  owner: string;
}

export interface ProblemMatcherIssue {
  code:
    | 'unknown-builtin'
    | 'invalid-matcher'
    | 'invalid-regexp'
    | 'index-out-of-range'
    | 'missing-message'
    | 'invalid-severity'
    | 'invalid-file-location'
    | 'background-missing-pattern'
    | 'loop-not-last';
  message: string;
}

export interface ResolvedProblemMatcher {
  /** Built-in name without `$`, when resolved from one. */
  name?: string | undefined;
  owner: string;
  source?: string | undefined;
  severity: ProblemSeverity;
  fileLocation: 'absolute' | 'relative' | ['relative', string];
  patterns: ProblemMatcherPattern[];
  background?: { activeOnStart: boolean; begins: RegExp; ends: RegExp } | undefined;
}

const TSC_PATTERN: ProblemMatcherPattern = {
  regexp: '^([^\\s].*)\\((\\d+),(\\d+)\\):\\s*(error|warning|info)\\s+(TS\\d+)\\s*:\\s*(.*)$',
  file: 1,
  line: 2,
  column: 3,
  severity: 4,
  code: 5,
  message: 6,
};

const BUILTIN_MATCHERS: Record<string, ProblemMatcher> = {
  tsc: { owner: 'typescript', source: 'tsc', pattern: TSC_PATTERN },
  'tsc-watch': {
    owner: 'typescript',
    source: 'tsc',
    pattern: TSC_PATTERN,
    background: {
      activeOnStart: true,
      beginsPattern:
        '^\\s*(.*?)\\s*-\\s*File change detected\\. Starting incremental compilation\\.\\.\\.',
      endsPattern: '^\\s*(.*?)\\s*-\\s*Compilation complete\\. Watching for file changes\\.',
    },
  },
  gcc: {
    owner: 'gcc',
    source: 'gcc',
    pattern: {
      regexp:
        '^((?:[a-zA-Z]:)?[^:\\s][^:]*):(\\d+)(?::(\\d+))?:\\s*(fatal error|error|warning|info):\\s*(.*)$',
      file: 1,
      line: 2,
      column: 3,
      severity: 4,
      message: 5,
    },
  },
  msCompile: {
    owner: 'msCompile',
    source: 'msCompile',
    pattern: {
      regexp:
        '^\\s*(.*)\\((\\d+)(?:,(\\d+))?\\):\\s*(error|warning|info)\\s+([A-Za-z]+\\d+)\\s*:\\s*(.*?)(?:\\s+\\[.*\\])?$',
      file: 1,
      line: 2,
      column: 3,
      severity: 4,
      code: 5,
      message: 6,
    },
  },
};

export const BUILTIN_PROBLEM_MATCHER_NAMES: string[] = Object.keys(BUILTIN_MATCHERS).map(
  (name) => `$${name}`,
);

/** Count capturing groups, ignoring escapes, classes and non-capturing forms. */
function countCaptureGroups(regexp: string): number {
  let groups = 0;
  let inClass = false;
  for (let i = 0; i < regexp.length; i += 1) {
    const ch = regexp[i];
    if (ch === '\\') {
      i += 1;
    } else if (inClass) {
      if (ch === ']') inClass = false;
    } else if (ch === '[') {
      inClass = true;
    } else if (ch === '(') {
      if (regexp[i + 1] !== '?') groups += 1;
      else if (regexp[i + 2] === '<' && regexp[i + 3] !== '=' && regexp[i + 3] !== '!') groups += 1;
    }
  }
  return groups;
}

const INDEX_FIELDS = [
  'file',
  'line',
  'column',
  'endLine',
  'endColumn',
  'severity',
  'code',
  'message',
] as const;

function validatePatterns(
  patterns: ProblemMatcherPattern[],
  issues: ProblemMatcherIssue[],
): boolean {
  let valid = true;
  patterns.forEach((pattern, index) => {
    try {
      new RegExp(pattern.regexp);
    } catch {
      issues.push({ code: 'invalid-regexp', message: `Invalid pattern regexp: ${pattern.regexp}` });
      valid = false;
      return;
    }
    const groups = countCaptureGroups(pattern.regexp);
    for (const field of INDEX_FIELDS) {
      const at = pattern[field];
      if (at !== undefined && (!Number.isInteger(at) || at < 1 || at > groups)) {
        issues.push({
          code: 'index-out-of-range',
          message: `Pattern ${field} index ${at} is outside 1..${groups} capture groups`,
        });
        valid = false;
      }
    }
    if (pattern.loop && index !== patterns.length - 1) {
      issues.push({ code: 'loop-not-last', message: 'Only the last pattern may loop' });
      valid = false;
    }
  });
  if (!patterns.some((pattern) => pattern.message !== undefined)) {
    issues.push({ code: 'missing-message', message: 'Problem matcher captures no message' });
    valid = false;
  }
  return valid;
}

function resolveBackground(
  matcher: ProblemMatcher,
  issues: ProblemMatcherIssue[],
): { background: ResolvedProblemMatcher['background']; valid: boolean } {
  if (matcher.background === undefined) return { background: undefined, valid: true };
  const begins =
    typeof matcher.background.beginsPattern === 'string'
      ? matcher.background.beginsPattern
      : matcher.background.beginsPattern?.regexp;
  const ends =
    typeof matcher.background.endsPattern === 'string'
      ? matcher.background.endsPattern
      : matcher.background.endsPattern?.regexp;
  if (!begins || !ends) {
    issues.push({
      code: 'background-missing-pattern',
      message: 'Background matcher needs beginsPattern and endsPattern',
    });
    return { background: undefined, valid: false };
  }
  try {
    return {
      background: {
        activeOnStart: matcher.background.activeOnStart ?? false,
        begins: new RegExp(begins),
        ends: new RegExp(ends),
      },
      valid: true,
    };
  } catch {
    issues.push({ code: 'invalid-regexp', message: 'Invalid background pattern regexp' });
    return { background: undefined, valid: false };
  }
}

function backgroundTransition(
  matcher: ResolvedProblemMatcher,
  active: boolean,
  line: string,
): { active: boolean; event: ProblemMatcherStep['backgroundEvent'] } {
  if (!matcher.background) return { active, event: null };
  if (!active && matcher.background.begins.test(line)) return { active: true, event: 'began' };
  if (active && matcher.background.ends.test(line)) return { active: false, event: 'ended' };
  return { active, event: null };
}

function resolveOne(
  spec: string | ProblemMatcher,
  issues: ProblemMatcherIssue[],
): ResolvedProblemMatcher | null {
  let name: string | undefined;
  let matcher: ProblemMatcher;
  if (typeof spec === 'string') {
    name = spec.startsWith('$') ? spec.slice(1) : spec;
    const builtin = BUILTIN_MATCHERS[name];
    if (!builtin) {
      issues.push({ code: 'unknown-builtin', message: `Unknown problem matcher: ${spec}` });
      return null;
    }
    matcher = builtin;
  } else if (typeof spec === 'object' && spec !== null) {
    matcher = spec;
  } else {
    issues.push({ code: 'invalid-matcher', message: 'Problem matcher is not a name or object' });
    return null;
  }

  const patterns = Array.isArray(matcher.pattern) ? matcher.pattern : [matcher.pattern];
  if (
    patterns.length === 0 ||
    patterns.some((pattern) => !pattern || typeof pattern.regexp !== 'string' || !pattern.regexp)
  ) {
    issues.push({ code: 'invalid-matcher', message: 'Problem matcher has no pattern regexp' });
    return null;
  }
  let valid = validatePatterns(patterns, issues);
  if (
    matcher.severity !== undefined &&
    matcher.severity !== 'error' &&
    matcher.severity !== 'warning' &&
    matcher.severity !== 'info'
  ) {
    issues.push({ code: 'invalid-severity', message: `Invalid severity: ${matcher.severity}` });
    valid = false;
  }
  const fileLocation = matcher.fileLocation ?? 'absolute';
  if (
    fileLocation !== 'absolute' &&
    fileLocation !== 'relative' &&
    !(
      Array.isArray(fileLocation) &&
      fileLocation[0] === 'relative' &&
      typeof fileLocation[1] === 'string'
    )
  ) {
    issues.push({ code: 'invalid-file-location', message: 'Invalid fileLocation' });
    valid = false;
  }

  const { background, valid: backgroundValid } = resolveBackground(matcher, issues);
  valid = valid && backgroundValid;
  if (!valid) return null;
  return {
    name,
    owner: matcher.owner ?? name ?? 'task',
    source: matcher.source,
    severity: matcher.severity ?? 'error',
    fileLocation,
    patterns,
    background,
  };
}

/** Resolve a tasks.json `problemMatcher` value; invalid entries are named, never matched. */
export function resolveProblemMatchers(spec: ProblemMatcherSpec): {
  matchers: ResolvedProblemMatcher[];
  issues: ProblemMatcherIssue[];
} {
  const issues: ProblemMatcherIssue[] = [];
  const matchers: ResolvedProblemMatcher[] = [];
  for (const entry of Array.isArray(spec) ? spec : [spec]) {
    const resolved = resolveOne(entry, issues);
    if (resolved) matchers.push(resolved);
  }
  return { matchers, issues };
}

interface Captured {
  file?: string | undefined;
  line?: number | undefined;
  column?: number | undefined;
  endLine?: number | undefined;
  endColumn?: number | undefined;
  severity?: ProblemSeverity | undefined;
  code?: string | undefined;
  message?: string | undefined;
}

function parseSeverity(text: string | undefined): ProblemSeverity | undefined {
  switch (text?.trim().toLowerCase()) {
    case 'error':
    case 'fatal error':
      return 'error';
    case 'warning':
      return 'warning';
    case 'info':
    case 'information':
    case 'hint':
      return 'info';
    default:
      return undefined;
  }
}

function parsePosition(text: string | undefined): number | undefined {
  if (text === undefined) return undefined;
  const value = Number.parseInt(text, 10);
  return Number.isInteger(value) && value >= 1 ? value : undefined;
}

function capture(pattern: ProblemMatcherPattern, match: RegExpExecArray): Captured {
  const at = (index: number | undefined) => (index === undefined ? undefined : match[index]);
  const captured: Captured = {};
  const file = at(pattern.file)?.trim();
  if (file) captured.file = file;
  // A line capture may carry "line,column" or "line,column,endLine,endColumn".
  const lineParts = at(pattern.line)
    ?.split(',')
    .map((part) => parsePosition(part.trim()));
  if (lineParts?.[0] !== undefined) captured.line = lineParts[0];
  if (lineParts?.[1] !== undefined) captured.column = lineParts[1];
  if (lineParts?.[2] !== undefined) captured.endLine = lineParts[2];
  if (lineParts?.[3] !== undefined) captured.endColumn = lineParts[3];
  const column = parsePosition(at(pattern.column));
  if (column !== undefined) captured.column = column;
  const endLine = parsePosition(at(pattern.endLine));
  if (endLine !== undefined) captured.endLine = endLine;
  const endColumn = parsePosition(at(pattern.endColumn));
  if (endColumn !== undefined) captured.endColumn = endColumn;
  const severity = parseSeverity(at(pattern.severity));
  if (severity !== undefined) captured.severity = severity;
  const code = at(pattern.code)?.trim();
  if (code) captured.code = code;
  const message = at(pattern.message)?.trim();
  if (message) captured.message = message;
  return captured;
}

function resolveFile(matcher: ResolvedProblemMatcher, file: string): string {
  if (!file || matcher.fileLocation === 'absolute') return file;
  const isAbsolute =
    file.startsWith('/') || file.startsWith('\\\\') || /^[a-zA-Z]:[\\/]/.test(file);
  if (isAbsolute) return file;
  if (matcher.fileLocation === 'relative') return file;
  const base = matcher.fileLocation[1];
  const sep = base.includes('\\') && !base.includes('/') ? '\\' : '/';
  return `${base.replace(/[\\/]+$/, '')}${sep}${file.replace(/^[\\/]+/, '')}`;
}

export interface ProblemMatcherStep {
  problems: TaskProblem[];
  backgroundEvent: 'began' | 'ended' | null;
  backgroundActive: boolean;
}

export interface ProblemMatcherSession {
  push(line: string): ProblemMatcherStep;
  readonly backgroundActive: boolean;
  reset(): void;
}

/**
 * Stateful line feeder for one resolved matcher: multi-line pattern
 * sequences, a looping last pattern, and background begin/end
 * tracking. A line that breaks a sequence is retried against the
 * first pattern so the start of the next problem is never swallowed.
 */
export function createProblemMatcherSession(
  matcher: ResolvedProblemMatcher,
): ProblemMatcherSession {
  const regexps = matcher.patterns.map((pattern) => new RegExp(pattern.regexp));
  let step = 0;
  let pending: Captured = {};
  let active = matcher.background?.activeOnStart ?? false;

  const emit = (captured: Captured): TaskProblem | null => {
    if (!captured.message) return null;
    return {
      file: resolveFile(matcher, captured.file ?? ''),
      line: captured.line ?? 1,
      column: captured.column ?? 1,
      endLine: captured.endLine,
      endColumn: captured.endColumn,
      severity: captured.severity ?? matcher.severity,
      code: captured.code,
      message: captured.message,
      source: matcher.source,
      owner: matcher.owner,
    };
  };

  return {
    get backgroundActive() {
      return active;
    },
    reset() {
      step = 0;
      pending = {};
      active = matcher.background?.activeOnStart ?? false;
    },
    push(line) {
      const transition = backgroundTransition(matcher, active, line);
      active = transition.active;
      const backgroundEvent = transition.event;
      const problems: TaskProblem[] = [];
      let match = regexps[step]?.exec(line);
      if (!match && step > 0) {
        step = 0;
        pending = {};
        match = regexps[0]?.exec(line);
      }
      if (match) {
        const pattern = matcher.patterns[step];
        if (pattern) pending = { ...pending, ...capture(pattern, match) };
        if (step === matcher.patterns.length - 1) {
          const problem = emit(pending);
          if (problem) problems.push(problem);
          if (pattern?.loop) {
            // Keep the context captures; the looping pattern overwrites its own.
            pending = { ...pending, message: undefined, code: undefined };
          } else {
            step = 0;
            pending = {};
          }
        } else {
          step += 1;
        }
      }
      return { problems, backgroundEvent, backgroundActive: active };
    },
  };
}

/** Match a whole output blob against a tasks.json `problemMatcher` value. */
export function matchProblemOutput(
  spec: ProblemMatcherSpec,
  output: string,
): { problems: TaskProblem[]; issues: ProblemMatcherIssue[]; backgroundActive: boolean } {
  const { matchers, issues } = resolveProblemMatchers(spec);
  const sessions = matchers.map((matcher) => createProblemMatcherSession(matcher));
  const problems: TaskProblem[] = [];
  for (const line of output.split(/\r?\n/)) {
    for (const session of sessions) problems.push(...session.push(line).problems);
  }
  return {
    problems,
    issues,
    backgroundActive: sessions.some((session) => session.backgroundActive),
  };
}

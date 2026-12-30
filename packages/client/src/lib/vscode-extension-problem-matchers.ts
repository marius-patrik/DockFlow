/**
 * VS Code extension problem matchers (§14, `contributes.problemMatchers`
 * + `contributes.problemPatterns`) — pure engine.
 *
 * Parses and validates the contribution points out of an extension
 * manifest (`package.json` `contributes`), resolves named pattern
 * references, and matches task/tool output lines into problems. Supports
 * the VS Code semantics that matter for a host: 1-based capture-group
 * indices for file/location/line/character/endLine/endCharacter/
 * message/code/severity, multi-line pattern sequences with a looping
 * final pattern, `fileLocation` absolute/relative/autoDetect resolution,
 * and background begins/ends patterns for watch tasks.
 *
 * Fail-closed: an invalid contribution is refused by name in `issues`
 * and never compiled; a line that does not match yields no problem
 * rather than a fabricated one.
 */

export type ProblemSeverity = 'error' | 'warning' | 'info' | 'hint';

export interface ProblemPatternContribution {
  name?: string;
  regexp: string;
  file?: number;
  location?: number;
  line?: number;
  character?: number;
  endLine?: number;
  endCharacter?: number;
  message?: number;
  code?: number;
  severity?: number;
  loop?: boolean;
}

export type ProblemFileLocation =
  'absolute' | 'relative' | 'autoDetect' | readonly ['relative', string];

export interface ProblemMatcherContribution {
  name: string;
  label?: string;
  owner?: string;
  source?: string;
  severity?: ProblemSeverity;
  fileLocation?: ProblemFileLocation;
  pattern: string | ProblemPatternContribution | readonly ProblemPatternContribution[];
  background?: {
    activeOnStart?: boolean;
    beginsPattern?: string | { regexp: string };
    endsPattern?: string | { regexp: string };
  };
}

export interface ExtensionProblem {
  matcher: string;
  owner: string;
  source: string;
  file: string;
  line: number;
  character: number;
  endLine: number;
  endCharacter: number;
  message: string;
  severity: ProblemSeverity;
  code: string | null;
}

export interface ProblemMatcherIssue {
  path: string;
  message: string;
}

interface CompiledPattern {
  contribution: ProblemPatternContribution;
  regex: RegExp;
}

export interface CompiledProblemMatcher {
  name: string;
  label: string;
  owner: string;
  source: string;
  severity: ProblemSeverity;
  fileLocation: ProblemFileLocation;
  patterns: readonly CompiledPattern[];
  background: {
    activeOnStart: boolean;
    begins: RegExp | null;
    ends: RegExp | null;
  } | null;
}

export interface ParsedProblemMatchers {
  matchers: CompiledProblemMatcher[];
  issues: ProblemMatcherIssue[];
}

const SEVERITIES: ReadonlySet<string> = new Set(['error', 'warning', 'info', 'hint']);
const GROUP_FIELDS = [
  'file',
  'location',
  'line',
  'character',
  'endLine',
  'endCharacter',
  'message',
  'code',
  'severity',
] as const;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function captureGroupCount(source: string): number {
  const empty = new RegExp(`${source}|`).exec('');
  return (empty?.length ?? 1) - 1;
}

function compilePattern(
  raw: unknown,
  path: string,
  issues: ProblemMatcherIssue[],
): CompiledPattern | null {
  if (!isRecord(raw) || typeof raw.regexp !== 'string' || raw.regexp === '') {
    issues.push({ path, message: 'pattern requires a non-empty regexp string' });
    return null;
  }
  let regex: RegExp;
  try {
    regex = new RegExp(raw.regexp);
  } catch {
    issues.push({ path, message: `invalid regexp: ${raw.regexp}` });
    return null;
  }
  const groups = captureGroupCount(raw.regexp);
  const contribution: ProblemPatternContribution = { regexp: raw.regexp };
  if (typeof raw.name === 'string') contribution.name = raw.name;
  if (raw.loop === true) contribution.loop = true;
  for (const field of GROUP_FIELDS) {
    const value = raw[field];
    if (value === undefined) continue;
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > groups) {
      issues.push({
        path: `${path}.${field}`,
        message: `capture group ${String(value)} out of range 1..${groups}`,
      });
      return null;
    }
    contribution[field] = value;
  }
  return { contribution, regex };
}

function compileBackgroundPattern(
  raw: unknown,
  path: string,
  issues: ProblemMatcherIssue[],
): RegExp | null {
  const source =
    typeof raw === 'string'
      ? raw
      : isRecord(raw) && typeof raw.regexp === 'string'
        ? raw.regexp
        : null;
  if (source === null) {
    issues.push({ path, message: 'background pattern requires a regexp string' });
    return null;
  }
  try {
    return new RegExp(source);
  } catch {
    issues.push({ path, message: `invalid regexp: ${source}` });
    return null;
  }
}

function parseFileLocation(
  raw: unknown,
  path: string,
  issues: ProblemMatcherIssue[],
): ProblemFileLocation | null {
  if (raw === undefined) return 'absolute';
  if (raw === 'absolute' || raw === 'relative' || raw === 'autoDetect') return raw;
  if (
    Array.isArray(raw) &&
    raw.length === 2 &&
    raw[0] === 'relative' &&
    typeof raw[1] === 'string'
  ) {
    return ['relative', raw[1]];
  }
  issues.push({ path, message: `unsupported fileLocation: ${JSON.stringify(raw)}` });
  return null;
}

function resolvePatterns(
  rawPattern: unknown,
  namedPatterns: ReadonlyMap<string, CompiledPattern>,
  path: string,
  issues: ProblemMatcherIssue[],
): CompiledPattern[] | null {
  if (typeof rawPattern === 'string') {
    const ref = rawPattern.startsWith('$') ? rawPattern.slice(1) : rawPattern;
    const named = namedPatterns.get(ref);
    if (!named) {
      issues.push({ path: `${path}.pattern`, message: `unknown problem pattern: ${rawPattern}` });
      return null;
    }
    return [named];
  }
  if (Array.isArray(rawPattern)) {
    if (rawPattern.length === 0) {
      issues.push({ path: `${path}.pattern`, message: 'pattern array must not be empty' });
      return null;
    }
    const compiled = rawPattern.map((entry, i) =>
      compilePattern(entry, `${path}.pattern[${i}]`, issues),
    );
    return compiled.every((entry) => entry !== null) ? (compiled as CompiledPattern[]) : null;
  }
  const compiled = compilePattern(rawPattern, `${path}.pattern`, issues);
  return compiled ? [compiled] : null;
}

function parseBackground(
  raw: unknown,
  path: string,
  issues: ProblemMatcherIssue[],
): { ok: boolean; background: CompiledProblemMatcher['background'] } {
  if (!isRecord(raw)) return { ok: true, background: null };
  const begins =
    raw.beginsPattern === undefined
      ? null
      : compileBackgroundPattern(raw.beginsPattern, `${path}.background.beginsPattern`, issues);
  const ends =
    raw.endsPattern === undefined
      ? null
      : compileBackgroundPattern(raw.endsPattern, `${path}.background.endsPattern`, issues);
  if ((raw.beginsPattern !== undefined && !begins) || (raw.endsPattern !== undefined && !ends)) {
    return { ok: false, background: null };
  }
  return { ok: true, background: { activeOnStart: raw.activeOnStart === true, begins, ends } };
}

/**
 * Parse `contributes.problemPatterns` + `contributes.problemMatchers`
 * from an extension manifest. Named patterns are referenced from a
 * matcher as `"$name"` (VS Code form) or `"name"`.
 */
export function parseProblemMatcherContributions(manifest: unknown): ParsedProblemMatchers {
  const issues: ProblemMatcherIssue[] = [];
  const matchers: CompiledProblemMatcher[] = [];
  const contributes =
    isRecord(manifest) && isRecord(manifest.contributes) ? manifest.contributes : null;
  if (!contributes) return { matchers, issues };

  const namedPatterns = new Map<string, CompiledPattern>();
  const rawPatterns = Array.isArray(contributes.problemPatterns) ? contributes.problemPatterns : [];
  rawPatterns.forEach((raw, index) => {
    const path = `contributes.problemPatterns[${index}]`;
    const compiled = compilePattern(raw, path, issues);
    if (!compiled) return;
    const name = compiled.contribution.name;
    if (!name) {
      issues.push({ path, message: 'problem pattern requires a name' });
      return;
    }
    if (namedPatterns.has(name)) {
      issues.push({ path, message: `duplicate problem pattern name: ${name}` });
      return;
    }
    namedPatterns.set(name, compiled);
  });

  const seen = new Set<string>();
  const rawMatchers = Array.isArray(contributes.problemMatchers) ? contributes.problemMatchers : [];
  rawMatchers.forEach((raw, index) => {
    const path = `contributes.problemMatchers[${index}]`;
    if (!isRecord(raw) || typeof raw.name !== 'string' || raw.name === '') {
      issues.push({ path, message: 'problem matcher requires a name' });
      return;
    }
    if (seen.has(raw.name)) {
      issues.push({ path, message: `duplicate problem matcher name: ${raw.name}` });
      return;
    }

    const patterns = resolvePatterns(raw.pattern, namedPatterns, path, issues);
    if (!patterns) return;

    const captures = (field: 'file' | 'message') =>
      patterns.some((entry) => entry.contribution[field] !== undefined);
    if (!captures('file') || !captures('message')) {
      issues.push({
        path: `${path}.pattern`,
        message: 'pattern sequence must capture both file and message',
      });
      return;
    }
    if (patterns.some((entry, i) => entry.contribution.loop && i !== patterns.length - 1)) {
      issues.push({ path: `${path}.pattern`, message: 'only the final pattern may loop' });
      return;
    }

    const fileLocation = parseFileLocation(raw.fileLocation, `${path}.fileLocation`, issues);
    if (!fileLocation) return;

    let severity: ProblemSeverity = 'error';
    if (raw.severity !== undefined) {
      if (typeof raw.severity === 'string' && SEVERITIES.has(raw.severity)) {
        severity = raw.severity as ProblemSeverity;
      } else {
        issues.push({
          path: `${path}.severity`,
          message: `unsupported severity: ${String(raw.severity)}`,
        });
        return;
      }
    }

    const { ok, background } = parseBackground(raw.background, path, issues);
    if (!ok) return;

    seen.add(raw.name);
    matchers.push({
      name: raw.name,
      label: typeof raw.label === 'string' ? raw.label : raw.name,
      owner: typeof raw.owner === 'string' ? raw.owner : raw.name,
      source: typeof raw.source === 'string' ? raw.source : raw.name,
      severity,
      fileLocation,
      patterns,
      background,
    });
  });

  return { matchers, issues };
}

function group(match: RegExpExecArray, index: number | undefined): string | null {
  if (index === undefined) return null;
  const value = match[index];
  return value === undefined ? null : value;
}

function parsePositiveInt(value: string | null): number | null {
  if (value === null) return null;
  const parsed = Number.parseInt(value, 10);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : null;
}

function mapSeverity(text: string | null, fallback: ProblemSeverity): ProblemSeverity {
  if (!text) return fallback;
  switch (text.trim().toLowerCase()) {
    case 'error':
    case 'fatal':
      return 'error';
    case 'warning':
    case 'warn':
      return 'warning';
    case 'info':
    case 'information':
    case 'note':
      return 'info';
    case 'hint':
      return 'hint';
    default:
      return fallback;
  }
}

function resolveFile(
  matcher: CompiledProblemMatcher,
  file: string,
  workspaceRoot: string | undefined,
): string {
  const normalized = file.replaceAll('\\', '/');
  const isAbsolute = normalized.startsWith('/') || /^[a-zA-Z]:\//.test(normalized);
  const join = (base: string) =>
    `${base.replaceAll('\\', '/').replace(/\/+$/, '')}/${normalized.replace(/^\.\//, '')}`;
  switch (matcher.fileLocation) {
    case 'absolute':
      return normalized;
    case 'relative':
      return workspaceRoot ? join(workspaceRoot) : normalized;
    case 'autoDetect':
      return isAbsolute || !workspaceRoot ? normalized : join(workspaceRoot);
    default: {
      const base = matcher.fileLocation[1].replaceAll(
        '$' + '{workspaceFolder}',
        workspaceRoot ?? '$' + '{workspaceFolder}',
      );
      return base.includes('${') ? normalized : join(base);
    }
  }
}

interface ProblemPosition {
  line: number | null;
  character: number | null;
  endLine: number | null;
  endCharacter: number | null;
}

function applyLocation(position: ProblemPosition, location: string | null): void {
  if (!location) return;
  const parts = location.split(/[,:]/).map((part) => parsePositiveInt(part.trim()));
  if (parts[0]) position.line = parts[0];
  if (parts[1]) position.character = parts[1];
  if (parts[2]) position.endLine = parts[2];
  if (parts[3]) position.endCharacter = parts[3];
}

function problemFromMatches(
  matcher: CompiledProblemMatcher,
  matches: readonly RegExpExecArray[],
  workspaceRoot: string | undefined,
): ExtensionProblem | null {
  let file: string | null = null;
  let message: string | null = null;
  let code: string | null = null;
  let severityText: string | null = null;
  const position: ProblemPosition = {
    line: null,
    character: null,
    endLine: null,
    endCharacter: null,
  };

  for (const [i, pattern] of matcher.patterns.entries()) {
    const match = matches[i];
    if (!match) continue;
    const c = pattern.contribution;
    file = group(match, c.file) ?? file;
    message = group(match, c.message) ?? message;
    code = group(match, c.code) ?? code;
    severityText = group(match, c.severity) ?? severityText;
    position.line = parsePositiveInt(group(match, c.line)) ?? position.line;
    position.character = parsePositiveInt(group(match, c.character)) ?? position.character;
    position.endLine = parsePositiveInt(group(match, c.endLine)) ?? position.endLine;
    position.endCharacter = parsePositiveInt(group(match, c.endCharacter)) ?? position.endCharacter;
    applyLocation(position, group(match, c.location));
  }

  if (!file || message === null) return null;
  const resolvedLine = position.line ?? 1;
  const resolvedCharacter = position.character ?? 1;
  return {
    matcher: matcher.name,
    owner: matcher.owner,
    source: matcher.source,
    file: resolveFile(matcher, file, workspaceRoot),
    line: resolvedLine,
    character: resolvedCharacter,
    endLine: position.endLine ?? resolvedLine,
    endCharacter: position.endCharacter ?? resolvedCharacter,
    message: message.trim(),
    severity: mapSeverity(severityText, matcher.severity),
    code: code?.trim() ? code.trim() : null,
  };
}

export interface ProblemMatcherSession {
  /** Feed one output line; returns problems completed by this line. */
  push(line: string): ExtensionProblem[];
  /** True while a background (watch) cycle is between begins/ends. */
  readonly backgroundActive: boolean;
  /** True once a background cycle has ended (problems are final). */
  readonly backgroundEnded: boolean;
  reset(): void;
}

/**
 * Stateful matcher for one output stream: multi-line pattern sequences,
 * a looping final pattern, and background begins/ends tracking.
 */
export function createProblemMatcherSession(
  matcher: CompiledProblemMatcher,
  options: { workspaceRoot?: string } = {},
): ProblemMatcherSession {
  let pending: RegExpExecArray[] = [];
  let backgroundActive = matcher.background?.activeOnStart ?? false;
  let backgroundEnded = false;

  return {
    get backgroundActive() {
      return backgroundActive;
    },
    get backgroundEnded() {
      return backgroundEnded;
    },
    reset() {
      pending = [];
      backgroundActive = matcher.background?.activeOnStart ?? false;
      backgroundEnded = false;
    },
    push(text: string): ExtensionProblem[] {
      const background = matcher.background;
      if (background?.begins?.test(text)) {
        backgroundActive = true;
        backgroundEnded = false;
        pending = [];
        return [];
      }
      if (background?.ends?.test(text)) {
        backgroundActive = false;
        backgroundEnded = true;
        pending = [];
        return [];
      }

      const index = Math.min(pending.length, matcher.patterns.length - 1);
      const pattern = matcher.patterns[index];
      if (!pattern) return [];
      const match = pattern.regex.exec(text);
      if (!match) {
        // A non-matching line breaks a multi-line sequence; retry it as
        // the start of a fresh sequence before giving up on it.
        if (pending.length > 0) {
          pending = [];
          return this.push(text);
        }
        return [];
      }
      pending.push(match);
      const isFinal = index === matcher.patterns.length - 1;
      if (!isFinal) return [];

      const problem = problemFromMatches(matcher, pending, options.workspaceRoot);
      // Looping final pattern keeps the leading matches and collects
      // one problem per subsequent line; otherwise start over.
      pending = pattern.contribution.loop ? pending.slice(0, -1) : [];
      return problem ? [problem] : [];
    },
  };
}

/** Match a whole output block with one matcher, in order. */
export function matchProblemOutput(
  matcher: CompiledProblemMatcher,
  output: string,
  options: { workspaceRoot?: string } = {},
): ExtensionProblem[] {
  const session = createProblemMatcherSession(matcher, options);
  return output.split(/\r?\n/).flatMap((line) => session.push(line));
}

/**
 * VS Code TextMate grammar documents (§14 contribution points) — pure
 * validation of the files `contributes.grammars` entries point at:
 * pattern shape, capture tables, and `include` reference integrity.
 * Regexes are Oniguruma dialect, so only their shape is checked here;
 * compiling them with the JS engine would refuse valid grammars.
 */
import { type GrammarIssue, isValidScopeName } from './vscode-extension-grammars';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function issue(
  issues: GrammarIssue[],
  severity: GrammarIssue['severity'],
  code: string,
  message: string,
  path?: string,
): void {
  issues.push(path === undefined ? { severity, code, message } : { severity, code, message, path });
}

export type GrammarInclude =
  | { kind: 'self' | 'base'; raw: string }
  | { kind: 'local'; raw: string; repositoryKey: string }
  | { kind: 'external'; raw: string; scopeName: string; repositoryKey: string | null };

/** Parse a TextMate pattern `include` reference, or null when malformed. */
export function parseGrammarInclude(value: unknown): GrammarInclude | null {
  if (typeof value !== 'string' || value.length === 0) return null;
  if (value === '$self') return { kind: 'self', raw: value };
  if (value === '$base') return { kind: 'base', raw: value };
  if (value.startsWith('#')) {
    const repositoryKey = value.slice(1);
    return repositoryKey.length > 0 && !repositoryKey.includes('#')
      ? { kind: 'local', raw: value, repositoryKey }
      : null;
  }
  const hash = value.indexOf('#');
  const scopeName = hash === -1 ? value : value.slice(0, hash);
  const repositoryKey = hash === -1 ? null : value.slice(hash + 1);
  if (!isValidScopeName(scopeName)) return null;
  if (repositoryKey !== null && (repositoryKey.length === 0 || repositoryKey.includes('#'))) {
    return null;
  }
  return { kind: 'external', raw: value, scopeName, repositoryKey };
}

export interface GrammarDocumentSummary {
  scopeName: string;
  name: string | null;
  fileTypes: string[];
  firstLineMatch: string | null;
  patternCount: number;
  repositoryKeys: string[];
  includes: GrammarInclude[];
}

const MAX_PATTERN_DEPTH = 32;
const CAPTURE_KEY_RE = /^\d+$/;

interface DocumentWalk {
  issues: GrammarIssue[];
  includes: GrammarInclude[];
  patternCount: number;
  seen: Set<object>;
}

function validateScopeField(value: unknown, field: string, issues: GrammarIssue[]): void {
  if (value === undefined) return;
  // `name`/`contentName` may carry several space-separated scopes.
  const valid =
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value
      .trim()
      .split(/\s+/)
      .every((scope) => isValidScopeName(scope));
  if (!valid) {
    issue(
      issues,
      'warning',
      'invalid-pattern-scope',
      `${field} is not a scope name: ${String(value)}`,
      field,
    );
  }
}

function validateCaptures(value: unknown, field: string, walk: DocumentWalk, depth: number): void {
  if (value === undefined) return;
  if (!isRecord(value)) {
    issue(
      walk.issues,
      'error',
      'invalid-captures',
      `${field} must map capture indexes to patterns`,
      field,
    );
    return;
  }
  for (const [index, capture] of Object.entries(value)) {
    if (!CAPTURE_KEY_RE.test(index)) {
      issue(
        walk.issues,
        'error',
        'invalid-capture-index',
        `${field} key is not a capture index: ${index}`,
        field,
      );
      continue;
    }
    if (!isRecord(capture)) {
      issue(walk.issues, 'error', 'invalid-capture', `${field}[${index}] must be an object`, field);
      continue;
    }
    validatePattern(capture, walk, depth + 1);
  }
}

function validatePattern(
  pattern: Record<string, unknown>,
  walk: DocumentWalk,
  depth: number,
): void {
  if (walk.seen.has(pattern)) {
    issue(walk.issues, 'error', 'cyclic-pattern', 'grammar pattern graph contains a cycle');
    return;
  }
  if (depth > MAX_PATTERN_DEPTH) {
    issue(
      walk.issues,
      'error',
      'pattern-too-deep',
      `grammar patterns nest past ${MAX_PATTERN_DEPTH} levels`,
    );
    return;
  }
  walk.seen.add(pattern);
  walk.patternCount += 1;
  const { match, begin, end, while: whilePattern, include } = pattern;
  for (const [field, value] of [
    ['match', match],
    ['begin', begin],
    ['end', end],
    ['while', whilePattern],
  ] as const) {
    // Regexes are Oniguruma dialect; only shape is checked here, never
    // compiled with the JS engine, which would refuse valid grammars.
    if (value !== undefined && (typeof value !== 'string' || value.length === 0)) {
      issue(
        walk.issues,
        'error',
        'invalid-regex',
        `${field} must be a non-empty regex string`,
        field,
      );
    }
  }
  if (match !== undefined && begin !== undefined) {
    issue(walk.issues, 'error', 'match-and-begin', 'a pattern cannot carry both match and begin');
  }
  if (begin !== undefined && end === undefined && whilePattern === undefined) {
    issue(
      walk.issues,
      'error',
      'begin-without-end',
      'a begin pattern needs an end or while pattern',
    );
  }
  if (begin === undefined && (end !== undefined || whilePattern !== undefined)) {
    issue(
      walk.issues,
      'warning',
      'end-without-begin',
      'end/while without begin is ignored by tokenisers',
    );
  }
  if (include !== undefined) {
    const parsed = parseGrammarInclude(include);
    if (parsed === null) {
      issue(
        walk.issues,
        'error',
        'invalid-include',
        `include is not a valid reference: ${String(include)}`,
        'include',
      );
    } else {
      walk.includes.push(parsed);
    }
  }
  validateScopeField(pattern.name, 'name', walk.issues);
  validateScopeField(pattern.contentName, 'contentName', walk.issues);
  validateCaptures(pattern.captures, 'captures', walk, depth);
  validateCaptures(pattern.beginCaptures, 'beginCaptures', walk, depth);
  validateCaptures(pattern.endCaptures, 'endCaptures', walk, depth);
  validateCaptures(pattern.whileCaptures, 'whileCaptures', walk, depth);
  if (pattern.patterns !== undefined) {
    if (!Array.isArray(pattern.patterns)) {
      issue(walk.issues, 'error', 'invalid-patterns', 'patterns must be an array', 'patterns');
    } else {
      for (const child of pattern.patterns) {
        if (isRecord(child)) validatePattern(child, walk, depth + 1);
        else
          issue(
            walk.issues,
            'error',
            'invalid-pattern',
            'each pattern must be an object',
            'patterns',
          );
      }
    }
  }
  walk.seen.delete(pattern);
}

function validateTopPatterns(raw: Record<string, unknown>, walk: DocumentWalk): void {
  if (raw.patterns === undefined) {
    issue(
      walk.issues,
      'warning',
      'no-patterns',
      'grammar document declares no top-level patterns',
      'patterns',
    );
    return;
  }
  if (!Array.isArray(raw.patterns)) {
    issue(walk.issues, 'error', 'invalid-patterns', 'patterns must be an array', 'patterns');
    return;
  }
  for (const pattern of raw.patterns) {
    if (isRecord(pattern)) validatePattern(pattern, walk, 0);
    else
      issue(walk.issues, 'error', 'invalid-pattern', 'each pattern must be an object', 'patterns');
  }
}

function validateRepository(raw: Record<string, unknown>, walk: DocumentWalk): string[] {
  const keys: string[] = [];
  if (raw.repository === undefined) return keys;
  if (!isRecord(raw.repository)) {
    issue(
      walk.issues,
      'error',
      'invalid-repository',
      'repository must map names to patterns',
      'repository',
    );
    return keys;
  }
  for (const [key, entry] of Object.entries(raw.repository)) {
    if (key.length === 0 || key.includes('#')) {
      issue(
        walk.issues,
        'error',
        'invalid-repository-key',
        `repository key is not usable: ${key}`,
        'repository',
      );
      continue;
    }
    keys.push(key);
    if (isRecord(entry)) validatePattern(entry, walk, 0);
    else
      issue(
        walk.issues,
        'error',
        'invalid-pattern',
        `repository[${key}] must be an object`,
        'repository',
      );
  }
  return keys;
}

function normalizeFileTypes(raw: Record<string, unknown>, issues: GrammarIssue[]): string[] {
  const fileTypes: string[] = [];
  if (raw.fileTypes === undefined) return fileTypes;
  if (!Array.isArray(raw.fileTypes)) {
    issue(
      issues,
      'warning',
      'invalid-file-types',
      'fileTypes must be an array of extensions',
      'fileTypes',
    );
    return fileTypes;
  }
  for (const entry of raw.fileTypes) {
    if (typeof entry !== 'string' || entry.trim().length === 0) continue;
    const normalized = entry.trim().replace(/^\./, '').toLowerCase();
    if (!fileTypes.includes(normalized)) fileTypes.push(normalized);
  }
  return fileTypes;
}

function validateMarkers(raw: Record<string, unknown>, issues: GrammarIssue[]): void {
  for (const field of ['firstLineMatch', 'foldingStartMarker', 'foldingStopMarker'] as const) {
    if (raw[field] !== undefined && typeof raw[field] !== 'string') {
      issue(issues, 'warning', 'invalid-marker', `${field} must be a regex string`, field);
    }
  }
}

/**
 * Validate a parsed TextMate grammar document. Returns a summary the
 * host can register, or null when the document has no usable scope
 * name. Local `#repository` includes must resolve inside the document;
 * external includes are reported for the registry to resolve.
 */
export function validateGrammarDocument(
  raw: unknown,
  expectedScopeName?: string,
): { document: GrammarDocumentSummary | null; issues: GrammarIssue[] } {
  const issues: GrammarIssue[] = [];
  if (!isRecord(raw)) {
    issue(issues, 'error', 'invalid-grammar-document', 'grammar document must be an object');
    return { document: null, issues };
  }
  if (!isValidScopeName(raw.scopeName)) {
    issue(
      issues,
      'error',
      'invalid-scope-name',
      `grammar document scopeName is not a scope name: ${String(raw.scopeName)}`,
      'scopeName',
    );
    return { document: null, issues };
  }
  if (expectedScopeName !== undefined && raw.scopeName !== expectedScopeName) {
    issue(
      issues,
      'warning',
      'scope-mismatch',
      `grammar document scope ${raw.scopeName} differs from contribution ${expectedScopeName}`,
      'scopeName',
    );
  }
  const walk: DocumentWalk = { issues, includes: [], patternCount: 0, seen: new Set() };
  validateTopPatterns(raw, walk);
  const repositoryKeys = validateRepository(raw, walk);
  for (const include of walk.includes) {
    if (include.kind === 'local' && !repositoryKeys.includes(include.repositoryKey)) {
      issue(
        issues,
        'error',
        'unresolved-include',
        `include ${include.raw} has no repository entry`,
        'include',
      );
    }
  }
  const fileTypes = normalizeFileTypes(raw, issues);
  validateMarkers(raw, issues);
  return {
    document: {
      scopeName: raw.scopeName,
      name: typeof raw.name === 'string' ? raw.name : null,
      fileTypes,
      firstLineMatch: typeof raw.firstLineMatch === 'string' ? raw.firstLineMatch : null,
      patternCount: walk.patternCount,
      repositoryKeys,
      includes: walk.includes,
    },
    issues,
  };
}

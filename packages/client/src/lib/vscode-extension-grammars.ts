/**
 * VS Code extension grammars (§14 contribution points) — pure engine.
 *
 * Parses and validates `contributes.grammars` entries from extension
 * manifests, builds the scope/language/injection registry an extension
 * host resolves editor tokenisation through. Grammar document
 * validation lives in `vscode-grammar-document.ts`. Nothing here reads files,
 * tokenises text, or colours tokens: the host feeds manifests and
 * parsed grammar JSON in, and consumes the registry/lookups out.
 *
 * Registration is first-wins and deterministic, mirroring how a host
 * must behave when two extensions claim the same scope: the later
 * claim is refused by name in `issues`, never silently overriding the
 * grammar an already-open editor is using.
 */

export type GrammarTokenType = 'string' | 'comment' | 'other';
export type GrammarInjectionPriority = 'left' | 'right';
export type GrammarBracketKind = 'balanced' | 'unbalanced';
export type GrammarFileKind = 'json' | 'plist' | 'yaml';

export interface GrammarIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  /** Manifest/document field the issue belongs to, when known. */
  path?: string;
}

export interface GrammarInjectionTarget {
  scopeName: string;
  /** `L:` injections apply before the host grammar, `R:` (default) after. */
  priority: GrammarInjectionPriority;
}

export interface GrammarContribution {
  extensionId: string;
  /** Language this grammar tokenises, or null for injection/include-only. */
  language: string | null;
  scopeName: string;
  /** Normalised extension-relative path to the grammar document. */
  path: string;
  /** Embedded scope prefix -> language id for nested-language regions. */
  embeddedLanguages: Record<string, string>;
  /** Scope prefix -> coarse token type for bracket/string/comment logic. */
  tokenTypes: Record<string, GrammarTokenType>;
  injectTo: GrammarInjectionTarget[];
  balancedBracketScopes: string[];
  unbalancedBracketScopes: string[];
}

export interface GrammarParseResult {
  grammar: GrammarContribution | null;
  issues: GrammarIssue[];
}

const KNOWN_KEYS = new Set([
  'language',
  'scopeName',
  'path',
  'embeddedLanguages',
  'tokenTypes',
  'injectTo',
  'balancedBracketScopes',
  'unbalancedBracketScopes',
]);

const SCOPE_SEGMENT_RE = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
const LANGUAGE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_+-]*$/;
const TOKEN_TYPES = new Set<string>(['string', 'comment', 'other']);

/** A TextMate scope name: dot-separated segments, e.g. `source.ts`. */
export function isValidScopeName(value: unknown): value is string {
  if (typeof value !== 'string' || value.length === 0) return false;
  return value.split('.').every((segment) => SCOPE_SEGMENT_RE.test(segment));
}

export function isValidLanguageId(value: unknown): value is string {
  return typeof value === 'string' && LANGUAGE_ID_RE.test(value);
}

/**
 * True when `scope` is `prefix` or a segment-boundary descendant of it:
 * `string.quoted.double` matches prefix `string.quoted`, but
 * `stringquoted` never matches `string`.
 */
export function scopeMatchesPrefix(scope: string, prefix: string): boolean {
  return scope === prefix || scope.startsWith(`${prefix}.`);
}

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

/** Grammar document format implied by a contribution path, if recognised. */
export function grammarFileKind(path: string): GrammarFileKind | null {
  const lower = path.toLowerCase();
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.yaml') || lower.endsWith('.yml')) return 'yaml';
  if (lower.endsWith('.plist') || lower.endsWith('.tmlanguage')) return 'plist';
  return null;
}

/**
 * Normalise an extension-relative grammar path, or null when it escapes
 * the extension (absolute, drive/URL, or `..` traversal) or names no
 * recognisable grammar document.
 */
export function normalizeGrammarPath(value: unknown): string | null {
  if (typeof value !== 'string' || value.trim().length === 0) return null;
  const slashed = value.trim().replaceAll('\\', '/');
  if (slashed.startsWith('/') || /^[A-Za-z][A-Za-z0-9+.-]*:/.test(slashed)) return null;
  const segments: string[] = [];
  for (const segment of slashed.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') return null;
    segments.push(segment);
  }
  if (segments.length === 0) return null;
  const normalized = segments.join('/');
  return grammarFileKind(normalized) === null ? null : normalized;
}

/** Join a validated grammar path under an extension root, traversal-safe. */
export function resolveGrammarPath(extensionRoot: string, grammarPath: string): string | null {
  const normalized = normalizeGrammarPath(grammarPath);
  if (normalized === null) return null;
  const root = extensionRoot.replaceAll('\\', '/').replace(/\/+$/, '');
  return root.length === 0 ? normalized : `${root}/${normalized}`;
}

function parseScopeList(value: unknown, field: string, issues: GrammarIssue[]): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    issue(issues, 'error', 'invalid-scope-list', `${field} must be an array of scope names`, field);
    return [];
  }
  const scopes: string[] = [];
  for (const entry of value) {
    if (!isValidScopeName(entry)) {
      issue(
        issues,
        'error',
        'invalid-scope',
        `${field} entry is not a scope name: ${String(entry)}`,
        field,
      );
      continue;
    }
    if (scopes.includes(entry)) {
      issue(issues, 'warning', 'duplicate-scope', `${field} lists ${entry} twice`, field);
      continue;
    }
    scopes.push(entry);
  }
  return scopes;
}

function parseInjectTo(value: unknown, issues: GrammarIssue[]): GrammarInjectionTarget[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    issue(
      issues,
      'error',
      'invalid-inject-to',
      'injectTo must be an array of scope names',
      'injectTo',
    );
    return [];
  }
  const targets: GrammarInjectionTarget[] = [];
  for (const entry of value) {
    if (typeof entry !== 'string') {
      issue(
        issues,
        'error',
        'invalid-inject-to',
        `injectTo entry is not a string: ${String(entry)}`,
        'injectTo',
      );
      continue;
    }
    let priority: GrammarInjectionPriority = 'right';
    let scopeName = entry.trim();
    if (scopeName.startsWith('L:')) {
      priority = 'left';
      scopeName = scopeName.slice(2);
    } else if (scopeName.startsWith('R:')) {
      scopeName = scopeName.slice(2);
    }
    if (!isValidScopeName(scopeName)) {
      issue(
        issues,
        'error',
        'invalid-inject-to',
        `injectTo entry is not a scope name: ${entry}`,
        'injectTo',
      );
      continue;
    }
    if (targets.some((t) => t.scopeName === scopeName && t.priority === priority)) {
      issue(issues, 'warning', 'duplicate-inject-to', `injectTo lists ${entry} twice`, 'injectTo');
      continue;
    }
    targets.push({ scopeName, priority });
  }
  return targets;
}

function parseEmbeddedLanguages(value: unknown, issues: GrammarIssue[]): Record<string, string> {
  if (value === undefined) return {};
  if (!isRecord(value)) {
    issue(
      issues,
      'error',
      'invalid-embedded-languages',
      'embeddedLanguages must map scope names to language ids',
      'embeddedLanguages',
    );
    return {};
  }
  const embedded: Record<string, string> = {};
  for (const [scope, language] of Object.entries(value)) {
    if (!isValidScopeName(scope)) {
      issue(
        issues,
        'error',
        'invalid-scope',
        `embeddedLanguages key is not a scope name: ${scope}`,
        'embeddedLanguages',
      );
      continue;
    }
    if (!isValidLanguageId(language)) {
      issue(
        issues,
        'error',
        'invalid-language',
        `embeddedLanguages[${scope}] is not a language id: ${String(language)}`,
        'embeddedLanguages',
      );
      continue;
    }
    embedded[scope] = language;
  }
  return embedded;
}

function parseTokenTypes(value: unknown, issues: GrammarIssue[]): Record<string, GrammarTokenType> {
  if (value === undefined) return {};
  if (!isRecord(value)) {
    issue(
      issues,
      'error',
      'invalid-token-types',
      'tokenTypes must map scope names to token types',
      'tokenTypes',
    );
    return {};
  }
  const tokenTypes: Record<string, GrammarTokenType> = {};
  for (const [scope, tokenType] of Object.entries(value)) {
    if (!isValidScopeName(scope)) {
      issue(
        issues,
        'error',
        'invalid-scope',
        `tokenTypes key is not a scope name: ${scope}`,
        'tokenTypes',
      );
      continue;
    }
    if (typeof tokenType !== 'string' || !TOKEN_TYPES.has(tokenType)) {
      issue(
        issues,
        'error',
        'invalid-token-type',
        `tokenTypes[${scope}] must be string, comment, or other: ${String(tokenType)}`,
        'tokenTypes',
      );
      continue;
    }
    tokenTypes[scope] = tokenType as GrammarTokenType;
  }
  return tokenTypes;
}

/**
 * Parse one `contributes.grammars` entry. Identity fields (`scopeName`,
 * `path`) are fatal when invalid; optional fields with bad entries lose
 * only those entries, each named in `issues`.
 */
export function parseGrammarContribution(raw: unknown, extensionId: string): GrammarParseResult {
  const issues: GrammarIssue[] = [];
  if (!isRecord(raw)) {
    issue(issues, 'error', 'invalid-grammar', 'grammar contribution must be an object');
    return { grammar: null, issues };
  }
  for (const key of Object.keys(raw)) {
    if (!KNOWN_KEYS.has(key)) {
      issue(issues, 'warning', 'unknown-key', `unknown grammars key: ${key}`, key);
    }
  }
  if (!isValidScopeName(raw.scopeName)) {
    issue(
      issues,
      'error',
      'invalid-scope-name',
      `scopeName is not a scope name: ${String(raw.scopeName)}`,
      'scopeName',
    );
    return { grammar: null, issues };
  }
  const path = normalizeGrammarPath(raw.path);
  if (path === null) {
    issue(
      issues,
      'error',
      'invalid-path',
      `path must be an extension-relative grammar document: ${String(raw.path)}`,
      'path',
    );
    return { grammar: null, issues };
  }
  let language: string | null = null;
  if (raw.language !== undefined) {
    if (isValidLanguageId(raw.language)) {
      language = raw.language;
    } else {
      issue(
        issues,
        'error',
        'invalid-language',
        `language is not a language id: ${String(raw.language)}`,
        'language',
      );
    }
  }
  const injectTo = parseInjectTo(raw.injectTo, issues);
  const unbalancedBracketScopes = parseScopeList(
    raw.unbalancedBracketScopes,
    'unbalancedBracketScopes',
    issues,
  );
  let balancedBracketScopes = parseScopeList(
    raw.balancedBracketScopes,
    'balancedBracketScopes',
    issues,
  );
  const overlap = balancedBracketScopes.filter((scope) => unbalancedBracketScopes.includes(scope));
  if (overlap.length > 0) {
    issue(
      issues,
      'warning',
      'bracket-scope-overlap',
      `scopes listed as both balanced and unbalanced (unbalanced wins): ${overlap.join(', ')}`,
      'balancedBracketScopes',
    );
    balancedBracketScopes = balancedBracketScopes.filter((scope) => !overlap.includes(scope));
  }
  if (language === null && injectTo.length === 0) {
    issue(
      issues,
      'warning',
      'orphan-grammar',
      `grammar ${raw.scopeName} has no language and no injectTo; reachable only by include`,
    );
  }
  return {
    grammar: {
      extensionId,
      language,
      scopeName: raw.scopeName,
      path,
      embeddedLanguages: parseEmbeddedLanguages(raw.embeddedLanguages, issues),
      tokenTypes: parseTokenTypes(raw.tokenTypes, issues),
      injectTo,
      balancedBracketScopes,
      unbalancedBracketScopes,
    },
    issues,
  };
}

/** Parse a whole `contributes.grammars` array value. */
export function parseGrammarContributions(
  raw: unknown,
  extensionId: string,
): { grammars: GrammarContribution[]; issues: GrammarIssue[] } {
  if (raw === undefined) return { grammars: [], issues: [] };
  if (!Array.isArray(raw)) {
    return {
      grammars: [],
      issues: [
        {
          severity: 'error',
          code: 'invalid-grammars',
          message: 'contributes.grammars must be an array',
        },
      ],
    };
  }
  const grammars: GrammarContribution[] = [];
  const issues: GrammarIssue[] = [];
  for (const entry of raw) {
    const parsed = parseGrammarContribution(entry, extensionId);
    issues.push(...parsed.issues);
    if (parsed.grammar !== null) grammars.push(parsed.grammar);
  }
  return { grammars, issues };
}

/** Extract grammars from a parsed extension manifest (`package.json`). */
export function parseGrammarContributionsFromManifest(
  manifest: unknown,
  extensionId: string,
): { grammars: GrammarContribution[]; issues: GrammarIssue[] } {
  if (!isRecord(manifest)) {
    return {
      grammars: [],
      issues: [
        {
          severity: 'error',
          code: 'invalid-manifest',
          message: 'extension manifest must be an object',
        },
      ],
    };
  }
  if (manifest.contributes === undefined) return { grammars: [], issues: [] };
  if (!isRecord(manifest.contributes)) {
    return {
      grammars: [],
      issues: [
        {
          severity: 'error',
          code: 'invalid-contributes',
          message: 'manifest contributes must be an object',
        },
      ],
    };
  }
  return parseGrammarContributions(manifest.contributes.grammars, extensionId);
}

export interface GrammarRegistry {
  /** Accepted grammars in registration order. */
  grammars: GrammarContribution[];
  byScope: ReadonlyMap<string, GrammarContribution>;
  /** First grammar registered for each language id. */
  byLanguage: ReadonlyMap<string, GrammarContribution>;
  issues: GrammarIssue[];
}

/**
 * Build the registry from parsed contributions in registration order.
 * A second claim on a scope name is refused; a second grammar for a
 * language stays reachable by scope but does not take over the
 * language lookup.
 */
export function buildGrammarRegistry(
  contributions: readonly GrammarContribution[],
): GrammarRegistry {
  const grammars: GrammarContribution[] = [];
  const byScope = new Map<string, GrammarContribution>();
  const byLanguage = new Map<string, GrammarContribution>();
  const issues: GrammarIssue[] = [];
  for (const grammar of contributions) {
    const existing = byScope.get(grammar.scopeName);
    if (existing !== undefined) {
      issue(
        issues,
        'error',
        'duplicate-scope',
        `scope ${grammar.scopeName} already registered by ${existing.extensionId}; ` +
          `${grammar.extensionId} refused`,
      );
      continue;
    }
    byScope.set(grammar.scopeName, grammar);
    grammars.push(grammar);
    if (grammar.language !== null) {
      const languageOwner = byLanguage.get(grammar.language);
      if (languageOwner === undefined) {
        byLanguage.set(grammar.language, grammar);
      } else {
        issue(
          issues,
          'warning',
          'duplicate-language',
          `language ${grammar.language} already tokenised by ${languageOwner.scopeName} ` +
            `(${languageOwner.extensionId}); ${grammar.scopeName} reachable by scope only`,
        );
      }
    }
  }
  return { grammars, byScope, byLanguage, issues };
}

export function grammarForScope(
  registry: GrammarRegistry,
  scopeName: string,
): GrammarContribution | null {
  return registry.byScope.get(scopeName) ?? null;
}

export function grammarForLanguage(
  registry: GrammarRegistry,
  languageId: string,
): GrammarContribution | null {
  return registry.byLanguage.get(languageId) ?? null;
}

/**
 * Injection grammars applying to a document root scope, left-priority
 * first, registration order within each priority. A target matches the
 * root scope itself or a scope nested under the target.
 */
export function injectionsForScope(
  registry: GrammarRegistry,
  rootScope: string,
): GrammarContribution[] {
  const left: GrammarContribution[] = [];
  const right: GrammarContribution[] = [];
  for (const grammar of registry.grammars) {
    let matched: GrammarInjectionPriority | null = null;
    for (const target of grammar.injectTo) {
      if (!scopeMatchesPrefix(rootScope, target.scopeName)) continue;
      if (target.priority === 'left') matched = 'left';
      else if (matched === null) matched = 'right';
    }
    if (matched === 'left') left.push(grammar);
    else if (matched === 'right') right.push(grammar);
  }
  return [...left, ...right];
}

/** Injection grammars applying anywhere in a token's scope stack. */
export function injectionsForScopeStack(
  registry: GrammarRegistry,
  scopeStack: readonly string[],
): GrammarContribution[] {
  const seen = new Set<string>();
  const left: GrammarContribution[] = [];
  const right: GrammarContribution[] = [];
  for (const scope of scopeStack) {
    for (const grammar of injectionsForScope(registry, scope)) {
      if (seen.has(grammar.scopeName)) continue;
      seen.add(grammar.scopeName);
      const isLeft = grammar.injectTo.some(
        (t) => t.priority === 'left' && scopeStack.some((s) => scopeMatchesPrefix(s, t.scopeName)),
      );
      (isLeft ? left : right).push(grammar);
    }
  }
  return [...left, ...right];
}

function longestPrefixValue<T>(record: Record<string, T>, scope: string): T | null {
  let best: string | null = null;
  for (const prefix of Object.keys(record)) {
    if (!scopeMatchesPrefix(scope, prefix)) continue;
    if (best === null || prefix.length > best.length) best = prefix;
  }
  return best === null ? null : (record[best] as T);
}

/** Embedded language for a scope, by longest matching scope prefix. */
export function embeddedLanguageForScope(
  grammar: GrammarContribution,
  scope: string,
): string | null {
  return longestPrefixValue(grammar.embeddedLanguages, scope);
}

/** Embedded language for a token: innermost scope in the stack wins. */
export function embeddedLanguageForScopeStack(
  grammar: GrammarContribution,
  scopeStack: readonly string[],
): string | null {
  for (let i = scopeStack.length - 1; i >= 0; i -= 1) {
    const language = embeddedLanguageForScope(grammar, scopeStack[i] as string);
    if (language !== null) return language;
  }
  return null;
}

/** Coarse token type for a scope; `other` when no prefix matches. */
export function tokenTypeForScope(grammar: GrammarContribution, scope: string): GrammarTokenType {
  return longestPrefixValue(grammar.tokenTypes, scope) ?? 'other';
}

/**
 * Bracket classification for a scope: the longest matching declared
 * prefix decides, unbalanced winning an exact tie.
 */
export function bracketKindForScope(
  grammar: GrammarContribution,
  scope: string,
): GrammarBracketKind | null {
  let bestLength = -1;
  let kind: GrammarBracketKind | null = null;
  for (const prefix of grammar.balancedBracketScopes) {
    if (scopeMatchesPrefix(scope, prefix) && prefix.length > bestLength) {
      bestLength = prefix.length;
      kind = 'balanced';
    }
  }
  for (const prefix of grammar.unbalancedBracketScopes) {
    if (scopeMatchesPrefix(scope, prefix) && prefix.length >= bestLength) {
      bestLength = prefix.length;
      kind = 'unbalanced';
    }
  }
  return kind;
}

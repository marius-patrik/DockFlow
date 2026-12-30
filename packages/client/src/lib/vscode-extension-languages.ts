/**
 * VS Code extension `contributes.languages` + language configuration
 * (vscode.md §14, extension host contribution points) — pure engine.
 *
 * Parses and validates the `languages` contribution an extension
 * declares in package.json, builds a registry across extensions, and
 * resolves a file to a language id the way VS Code does: explicit
 * `files.associations` first, then exact filename, filename pattern,
 * longest matching extension, first-line (shebang) pattern, and
 * finally mimetype. Invalid contributions are refused by name in the
 * issue list, never silently coerced into a different language.
 *
 * The companion `parseLanguageConfiguration` validates the JSON file a
 * contribution points at with `configuration` (comments, brackets,
 * auto-closing/surrounding pairs, word pattern, indentation and
 * on-enter rules, folding markers) so editor behaviour comes from the
 * extension's own declaration, not a hardcoded table.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export interface LanguageIcon {
  light: string;
  dark: string;
}

export interface LanguageContribution {
  id: string;
  aliases: string[];
  extensions: string[];
  filenames: string[];
  filenamePatterns: string[];
  firstLine?: string;
  mimetypes: string[];
  configuration?: string;
  icon?: LanguageIcon;
}

export interface LanguageContributionIssue {
  /** Index into the contributed array, or -1 for the array itself. */
  index: number;
  code:
    | 'not-an-array'
    | 'not-an-object'
    | 'missing-id'
    | 'invalid-id'
    | 'invalid-field'
    | 'invalid-first-line'
    | 'invalid-configuration-path'
    | 'invalid-icon';
  message: string;
}

export interface ParsedLanguageContributions {
  languages: LanguageContribution[];
  issues: LanguageContributionIssue[];
}

const LANGUAGE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._+-]*$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringList(
  value: unknown,
  field: string,
  index: number,
  issues: LanguageContributionIssue[],
): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some((v) => typeof v !== 'string' || v === '')) {
    issues.push({
      index,
      code: 'invalid-field',
      message: `languages[${index}].${field} must be an array of non-empty strings`,
    });
    return [];
  }
  return [...new Set(value as string[])];
}

/** Extensions are stored lower-case with a leading dot (`.d.ts`). */
export function normalizeLanguageExtension(ext: string): string {
  const trimmed = ext.trim().toLowerCase();
  return trimmed.startsWith('.') ? trimmed : `.${trimmed}`;
}

function parseOne(
  raw: unknown,
  index: number,
): {
  language?: LanguageContribution;
  issues: LanguageContributionIssue[];
} {
  const issues: LanguageContributionIssue[] = [];
  if (!isRecord(raw)) {
    issues.push({ index, code: 'not-an-object', message: `languages[${index}] must be an object` });
    return { issues };
  }
  const id = raw.id;
  if (typeof id !== 'string' || id === '') {
    issues.push({ index, code: 'missing-id', message: `languages[${index}].id is required` });
    return { issues };
  }
  if (!LANGUAGE_ID_RE.test(id)) {
    issues.push({
      index,
      code: 'invalid-id',
      message: `languages[${index}].id "${id}" is not a valid language id`,
    });
    return { issues };
  }

  const language: LanguageContribution = {
    id,
    aliases: stringList(raw.aliases, 'aliases', index, issues),
    extensions: [
      ...new Set(
        stringList(raw.extensions, 'extensions', index, issues).map(normalizeLanguageExtension),
      ),
    ],
    filenames: stringList(raw.filenames, 'filenames', index, issues),
    filenamePatterns: stringList(raw.filenamePatterns, 'filenamePatterns', index, issues),
    mimetypes: stringList(raw.mimetypes, 'mimetypes', index, issues).map((m) => m.toLowerCase()),
  };

  if (raw.firstLine !== undefined) {
    if (typeof raw.firstLine !== 'string' || raw.firstLine === '') {
      issues.push({
        index,
        code: 'invalid-field',
        message: `languages[${index}].firstLine must be a non-empty string`,
      });
    } else {
      try {
        new RegExp(raw.firstLine);
        language.firstLine = raw.firstLine;
      } catch {
        issues.push({
          index,
          code: 'invalid-first-line',
          message: `languages[${index}].firstLine is not a valid regular expression`,
        });
      }
    }
  }

  if (raw.configuration !== undefined) {
    if (
      typeof raw.configuration !== 'string' ||
      !raw.configuration.startsWith('./') ||
      raw.configuration.includes('..')
    ) {
      issues.push({
        index,
        code: 'invalid-configuration-path',
        message: `languages[${index}].configuration must be a "./"-relative path inside the extension`,
      });
    } else {
      language.configuration = raw.configuration;
    }
  }

  if (raw.icon !== undefined) {
    if (
      !isRecord(raw.icon) ||
      typeof raw.icon.light !== 'string' ||
      typeof raw.icon.dark !== 'string' ||
      raw.icon.light === '' ||
      raw.icon.dark === ''
    ) {
      issues.push({
        index,
        code: 'invalid-icon',
        message: `languages[${index}].icon must have non-empty light and dark paths`,
      });
    } else {
      language.icon = { light: raw.icon.light, dark: raw.icon.dark };
    }
  }

  return { language, issues };
}

/** Parse `contributes.languages` from an extension manifest value. */
export function parseLanguageContributions(raw: unknown): ParsedLanguageContributions {
  if (raw === undefined) return { languages: [], issues: [] };
  if (!Array.isArray(raw)) {
    return {
      languages: [],
      issues: [
        { index: -1, code: 'not-an-array', message: 'contributes.languages must be an array' },
      ],
    };
  }
  const languages: LanguageContribution[] = [];
  const issues: LanguageContributionIssue[] = [];
  raw.forEach((entry, index) => {
    const parsed = parseOne(entry, index);
    issues.push(...parsed.issues);
    if (parsed.language) languages.push(parsed.language);
  });
  return { languages, issues };
}

export interface RegisteredLanguage extends LanguageContribution {
  /** Extension ids that contributed (parts of) this language, in order. */
  contributedBy: string[];
}

export interface LanguageRegistry {
  languages: RegisteredLanguage[];
  byId: Map<string, RegisteredLanguage>;
  /** Same filename/extension claimed by two different language ids. */
  conflicts: { kind: 'filename' | 'extension'; key: string; languageIds: string[] }[];
}

function mergeInto(
  target: RegisteredLanguage,
  next: LanguageContribution,
  extensionId: string,
): void {
  for (const field of [
    'aliases',
    'extensions',
    'filenames',
    'filenamePatterns',
    'mimetypes',
  ] as const) {
    for (const value of next[field]) {
      if (!target[field].includes(value)) target[field].push(value);
    }
  }
  // First contributor wins for scalar fields; later ones only fill gaps.
  if (target.firstLine === undefined && next.firstLine !== undefined)
    target.firstLine = next.firstLine;
  if (target.configuration === undefined && next.configuration !== undefined)
    target.configuration = next.configuration;
  if (target.icon === undefined && next.icon !== undefined) target.icon = next.icon;
  if (!target.contributedBy.includes(extensionId)) target.contributedBy.push(extensionId);
}

/**
 * Build the cross-extension registry. Contributions to the same
 * language id merge (VS Code behaviour: e.g. several extensions add
 * extensions to `json`); a filename or extension claimed by two
 * different ids is reported as a conflict and resolves to the first
 * registered claimant, deterministically.
 */
export function buildLanguageRegistry(
  contributions: { extensionId: string; languages: LanguageContribution[] }[],
): LanguageRegistry {
  const byId = new Map<string, RegisteredLanguage>();
  for (const { extensionId, languages } of contributions) {
    for (const language of languages) {
      const existing = byId.get(language.id);
      if (existing) mergeInto(existing, language, extensionId);
      else byId.set(language.id, { ...structuredClone(language), contributedBy: [extensionId] });
    }
  }
  const languages = [...byId.values()];
  const conflicts: LanguageRegistry['conflicts'] = [];
  for (const kind of ['filename', 'extension'] as const) {
    const claims = new Map<string, string[]>();
    for (const language of languages) {
      const keys = kind === 'filename' ? language.filenames : language.extensions;
      for (const key of keys) {
        const normalized = key.toLowerCase();
        const ids = claims.get(normalized) ?? [];
        if (!ids.includes(language.id)) ids.push(language.id);
        claims.set(normalized, ids);
      }
    }
    for (const [key, languageIds] of claims) {
      if (languageIds.length > 1) conflicts.push({ kind, key, languageIds });
    }
  }
  conflicts.sort((a, b) => a.kind.localeCompare(b.kind) || a.key.localeCompare(b.key));
  return { languages, byId, conflicts };
}

/** Display name: first alias (VS Code convention), else the id. */
export function languageDisplayName(language: LanguageContribution): string {
  return language.aliases[0] ?? language.id;
}

/** Activation event an extension uses to wake for this language. */
export function languageActivationEvent(languageId: string): string {
  return `onLanguage:${languageId}`;
}

/** Convert a VS Code filename glob (`*`, `?`, `{a,b}`) to a RegExp. */
export function filenamePatternToRegExp(pattern: string): RegExp {
  let out = '';
  for (let i = 0; i < pattern.length; i++) {
    const ch = pattern[i] as string;
    if (ch === '*') out += '.*';
    else if (ch === '?') out += '.';
    else if (ch === '{') {
      const close = pattern.indexOf('}', i);
      if (close === -1) out += '\\{';
      else {
        const alternatives = pattern
          .slice(i + 1, close)
          .split(',')
          .map((alt) => alt.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
        out += `(?:${alternatives.join('|')})`;
        i = close;
      }
    } else out += ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${out}$`, 'i');
}

export type LanguageDetectionVia =
  'association' | 'filename' | 'filenamePattern' | 'extension' | 'firstLine' | 'mimetype';

export interface LanguageDetection {
  languageId: string;
  via: LanguageDetectionVia;
  matched: string;
}

export interface LanguageDetectionInput {
  path: string;
  firstLine?: string;
  mimetype?: string;
  /** `files.associations`: filename glob -> language id. Wins over all. */
  associations?: Record<string, string>;
}

function baseName(path: string): string {
  const normalized = path.replaceAll('\\', '/');
  return normalized.slice(normalized.lastIndexOf('/') + 1);
}

/**
 * Resolve a file to a language. Returns null when nothing matches —
 * the caller keeps the plain-text fallback, this engine never guesses.
 * An association naming an unregistered language still wins (the user
 * said so explicitly; VS Code keeps the id and warns elsewhere).
 */
function detectByExtension(
  registry: LanguageRegistry,
  lowerName: string,
): LanguageDetection | null {
  // Longest extension wins so `.d.ts` beats `.ts`; registration order
  // breaks ties (first claimant, matching the conflict report).
  let best: LanguageDetection | null = null;
  for (const language of registry.languages) {
    for (const ext of language.extensions) {
      if (lowerName.length > ext.length && lowerName.endsWith(ext)) {
        if (!best || ext.length > best.matched.length) {
          best = { languageId: language.id, via: 'extension', matched: ext };
        }
      }
    }
  }
  return best;
}

function detectByContent(
  registry: LanguageRegistry,
  input: LanguageDetectionInput,
): LanguageDetection | null {
  if (input.firstLine !== undefined) {
    for (const language of registry.languages) {
      if (language.firstLine && new RegExp(language.firstLine).test(input.firstLine)) {
        return { languageId: language.id, via: 'firstLine', matched: language.firstLine };
      }
    }
  }
  if (input.mimetype !== undefined) {
    const mime = input.mimetype.toLowerCase().split(';')[0]?.trim();
    for (const language of registry.languages) {
      if (mime && language.mimetypes.includes(mime)) {
        return { languageId: language.id, via: 'mimetype', matched: mime };
      }
    }
  }
  return null;
}

export function detectLanguage(
  registry: LanguageRegistry,
  input: LanguageDetectionInput,
): LanguageDetection | null {
  const name = baseName(input.path);
  const lowerName = name.toLowerCase();

  for (const [pattern, languageId] of Object.entries(input.associations ?? {})) {
    if (filenamePatternToRegExp(pattern).test(name)) {
      return { languageId, via: 'association', matched: pattern };
    }
  }
  for (const language of registry.languages) {
    const hit = language.filenames.find((f) => f.toLowerCase() === lowerName);
    if (hit) return { languageId: language.id, via: 'filename', matched: hit };
  }
  for (const language of registry.languages) {
    const hit = language.filenamePatterns.find((p) => filenamePatternToRegExp(p).test(name));
    if (hit) return { languageId: language.id, via: 'filenamePattern', matched: hit };
  }
  return detectByExtension(registry, lowerName) ?? detectByContent(registry, input);
}

// ---------------------------------------------------------------------------
// Language configuration (the JSON file `configuration` points at)
// ---------------------------------------------------------------------------

export type IndentAction = 'none' | 'indent' | 'indentOutdent' | 'outdent';

export interface AutoClosingPair {
  open: string;
  close: string;
  notIn?: ('string' | 'comment' | 'regex')[];
}

export interface OnEnterRule {
  beforeText: string;
  afterText?: string;
  previousLineText?: string;
  action: { indent: IndentAction; appendText?: string; removeText?: number };
}

export interface LanguageConfiguration {
  comments?: { lineComment?: string; blockComment?: [string, string] };
  brackets: [string, string][];
  autoClosingPairs: AutoClosingPair[];
  surroundingPairs: [string, string][];
  wordPattern?: string;
  indentationRules?: { increaseIndentPattern: string; decreaseIndentPattern: string };
  onEnterRules: OnEnterRule[];
  folding?: { offSide?: boolean; markers?: { start: string; end: string } };
  autoCloseBefore?: string;
}

export interface LanguageConfigurationIssue {
  field: string;
  message: string;
}

const INDENT_ACTIONS: IndentAction[] = ['none', 'indent', 'indentOutdent', 'outdent'];
const NOT_IN = ['string', 'comment', 'regex'] as const;

function isValidRegExp(source: string): boolean {
  try {
    new RegExp(source);
    return true;
  } catch (error) {
    ignoreCaughtError(
      'validate language configuration regexp',
      error,
      'a regexp that does not compile is the false answer this check exists to give',
    );
    return false;
  }
}

function pairList(
  value: unknown,
  field: string,
  issues: LanguageConfigurationIssue[],
): [string, string][] {
  if (value === undefined) return [];
  if (
    !Array.isArray(value) ||
    value.some(
      (p) =>
        !Array.isArray(p) ||
        p.length !== 2 ||
        typeof p[0] !== 'string' ||
        typeof p[1] !== 'string' ||
        p[0] === '' ||
        p[1] === '',
    )
  ) {
    issues.push({ field, message: `${field} must be an array of [open, close] string pairs` });
    return [];
  }
  return value as [string, string][];
}

function regexField(
  value: unknown,
  field: string,
  issues: LanguageConfigurationIssue[],
): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value === '' || !isValidRegExp(value)) {
    issues.push({ field, message: `${field} must be a valid regular expression string` });
    return undefined;
  }
  return value;
}

type Issues = LanguageConfigurationIssue[];

function parseComments(
  raw: Record<string, unknown>,
  issues: Issues,
): LanguageConfiguration['comments'] {
  if (raw.comments === undefined) return undefined;
  if (!isRecord(raw.comments)) {
    issues.push({ field: 'comments', message: 'comments must be an object' });
    return undefined;
  }
  const comments: NonNullable<LanguageConfiguration['comments']> = {};
  if (typeof raw.comments.lineComment === 'string' && raw.comments.lineComment !== '') {
    comments.lineComment = raw.comments.lineComment;
  } else if (raw.comments.lineComment !== undefined) {
    issues.push({
      field: 'comments.lineComment',
      message: 'lineComment must be a non-empty string',
    });
  }
  const block = pairList(
    raw.comments.blockComment === undefined ? undefined : [raw.comments.blockComment],
    'comments.blockComment',
    issues,
  );
  if (block[0]) comments.blockComment = block[0];
  return comments;
}

function parseAutoClosingPairs(raw: Record<string, unknown>, issues: Issues): AutoClosingPair[] {
  if (raw.autoClosingPairs === undefined) return [];
  if (!Array.isArray(raw.autoClosingPairs)) {
    issues.push({ field: 'autoClosingPairs', message: 'autoClosingPairs must be an array' });
    return [];
  }
  const pairs: AutoClosingPair[] = [];
  raw.autoClosingPairs.forEach((pair, i) => {
    if (
      !isRecord(pair) ||
      typeof pair.open !== 'string' ||
      typeof pair.close !== 'string' ||
      pair.open === '' ||
      pair.close === ''
    ) {
      issues.push({
        field: `autoClosingPairs[${i}]`,
        message: 'each auto-closing pair needs non-empty open and close strings',
      });
      return;
    }
    const parsed: AutoClosingPair = { open: pair.open, close: pair.close };
    if (pair.notIn !== undefined) {
      if (
        !Array.isArray(pair.notIn) ||
        pair.notIn.some((v) => !(NOT_IN as readonly unknown[]).includes(v))
      ) {
        issues.push({
          field: `autoClosingPairs[${i}].notIn`,
          message: 'notIn entries must be "string", "comment" or "regex"',
        });
      } else {
        parsed.notIn = pair.notIn as NonNullable<AutoClosingPair['notIn']>;
      }
    }
    pairs.push(parsed);
  });
  return pairs;
}

function parseIndentationRules(
  raw: Record<string, unknown>,
  issues: Issues,
): LanguageConfiguration['indentationRules'] {
  if (raw.indentationRules === undefined) return undefined;
  if (!isRecord(raw.indentationRules)) {
    issues.push({ field: 'indentationRules', message: 'indentationRules must be an object' });
    return undefined;
  }
  const increase = regexField(
    raw.indentationRules.increaseIndentPattern,
    'indentationRules.increaseIndentPattern',
    issues,
  );
  const decrease = regexField(
    raw.indentationRules.decreaseIndentPattern,
    'indentationRules.decreaseIndentPattern',
    issues,
  );
  return increase && decrease
    ? { increaseIndentPattern: increase, decreaseIndentPattern: decrease }
    : undefined;
}

function parseOnEnterRules(raw: Record<string, unknown>, issues: Issues): OnEnterRule[] {
  if (raw.onEnterRules === undefined) return [];
  if (!Array.isArray(raw.onEnterRules)) {
    issues.push({ field: 'onEnterRules', message: 'onEnterRules must be an array' });
    return [];
  }
  const rules: OnEnterRule[] = [];
  raw.onEnterRules.forEach((rule, i) => {
    if (!isRecord(rule) || !isRecord(rule.action)) {
      issues.push({
        field: `onEnterRules[${i}]`,
        message: 'each on-enter rule needs an action object',
      });
      return;
    }
    const beforeText = regexField(rule.beforeText, `onEnterRules[${i}].beforeText`, issues);
    const indent = rule.action.indent;
    if (!beforeText || !(INDENT_ACTIONS as unknown[]).includes(indent)) {
      if (beforeText) {
        issues.push({
          field: `onEnterRules[${i}].action.indent`,
          message: `indent must be one of ${INDENT_ACTIONS.join(', ')}`,
        });
      }
      return;
    }
    const parsed: OnEnterRule = { beforeText, action: { indent: indent as IndentAction } };
    const afterText = regexField(rule.afterText, `onEnterRules[${i}].afterText`, issues);
    if (afterText !== undefined) parsed.afterText = afterText;
    const previousLineText = regexField(
      rule.previousLineText,
      `onEnterRules[${i}].previousLineText`,
      issues,
    );
    if (previousLineText !== undefined) parsed.previousLineText = previousLineText;
    if (typeof rule.action.appendText === 'string')
      parsed.action.appendText = rule.action.appendText;
    if (typeof rule.action.removeText === 'number' && rule.action.removeText >= 0) {
      parsed.action.removeText = rule.action.removeText;
    }
    rules.push(parsed);
  });
  return rules;
}

function parseFolding(
  raw: Record<string, unknown>,
  issues: Issues,
): LanguageConfiguration['folding'] {
  if (raw.folding === undefined) return undefined;
  if (!isRecord(raw.folding)) {
    issues.push({ field: 'folding', message: 'folding must be an object' });
    return undefined;
  }
  const folding: NonNullable<LanguageConfiguration['folding']> = {};
  if (typeof raw.folding.offSide === 'boolean') folding.offSide = raw.folding.offSide;
  if (raw.folding.markers !== undefined) {
    if (!isRecord(raw.folding.markers)) {
      issues.push({ field: 'folding.markers', message: 'folding.markers must be an object' });
    } else {
      const start = regexField(raw.folding.markers.start, 'folding.markers.start', issues);
      const end = regexField(raw.folding.markers.end, 'folding.markers.end', issues);
      if (start && end) folding.markers = { start, end };
    }
  }
  return folding;
}

/**
 * Validate a parsed language-configuration JSON value. Unknown fields
 * are ignored (forward compatibility with newer VS Code fields);
 * known fields with the wrong shape are dropped and reported by name.
 */
export function parseLanguageConfiguration(raw: unknown): {
  configuration: LanguageConfiguration;
  issues: LanguageConfigurationIssue[];
} {
  const issues: LanguageConfigurationIssue[] = [];
  const configuration: LanguageConfiguration = {
    brackets: [],
    autoClosingPairs: [],
    surroundingPairs: [],
    onEnterRules: [],
  };
  if (!isRecord(raw)) {
    return {
      configuration,
      issues: [{ field: '(root)', message: 'language configuration must be an object' }],
    };
  }
  const comments = parseComments(raw, issues);
  if (comments !== undefined) configuration.comments = comments;
  configuration.brackets = pairList(raw.brackets, 'brackets', issues);
  configuration.surroundingPairs = pairList(raw.surroundingPairs, 'surroundingPairs', issues);
  configuration.autoClosingPairs = parseAutoClosingPairs(raw, issues);
  const wordPattern = regexField(raw.wordPattern, 'wordPattern', issues);
  if (wordPattern !== undefined) configuration.wordPattern = wordPattern;
  if (typeof raw.autoCloseBefore === 'string') configuration.autoCloseBefore = raw.autoCloseBefore;
  else if (raw.autoCloseBefore !== undefined) {
    issues.push({ field: 'autoCloseBefore', message: 'autoCloseBefore must be a string' });
  }
  const indentationRules = parseIndentationRules(raw, issues);
  if (indentationRules !== undefined) configuration.indentationRules = indentationRules;
  configuration.onEnterRules = parseOnEnterRules(raw, issues);
  const folding = parseFolding(raw, issues);
  if (folding !== undefined) configuration.folding = folding;
  return { configuration, issues };
}

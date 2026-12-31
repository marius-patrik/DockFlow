/**
 * Extension JSON validation contributions (VS Code parity §14, PLAN 49):
 * parse, validate and match `contributes.jsonValidation` from an
 * extension manifest — each entry pairs one or more `fileMatch` glob
 * patterns with the `url` of a JSON Schema, either a path relative to
 * the extension folder (`./schemas/foo.json`) or an `http(s)` URL.
 * Pure, shared client/server; fetching/caching the schema document and
 * running JSON language validation against it remain.
 *
 * Fail-closed with named issues: an entry that is not an object, has
 * no usable `fileMatch` pattern, has no `url`, points outside the
 * extension folder (`../`, absolute paths), uses a scheme other than
 * http(s), or exactly duplicates an earlier entry is reported by name
 * and never registered.
 *
 * Matching follows the VS Code fileMatch shape: a pattern without a
 * slash matches the file's basename (`*.json`, `composer.json`), a
 * pattern with slashes matches the whole path or any segment-aligned
 * suffix of it (`schemas/*.json` also matches `a/schemas/x.json`), and
 * a leading slash anchors the pattern to the start of the path
 * (`/.babelrc`). Globs support `**` (any number of segments), `*`
 * (within a segment), `?` (one non-slash character) and `{a,b}`
 * alternatives.
 */
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

export type JsonSchemaUrlKind = 'extension-relative' | 'remote';

export interface JsonValidationContribution {
  extensionId: string;
  /** Glob patterns as contributed, trimmed and de-duplicated. */
  fileMatch: string[];
  /** Schema location as contributed (trimmed). */
  url: string;
  urlKind: JsonSchemaUrlKind;
}

export type JsonValidationIssueCode =
  | 'not-an-array'
  | 'not-an-object'
  | 'missing-file-match'
  | 'invalid-file-match'
  | 'missing-url'
  | 'invalid-url'
  | 'url-escapes-extension'
  | 'duplicate-contribution';

export interface JsonValidationIssue {
  code: JsonValidationIssueCode;
  message: string;
  extensionId: string;
  /** Index of the offending entry in the contributed array. */
  index?: number | undefined;
}

export interface JsonValidationParseResult {
  contributions: JsonValidationContribution[];
  issues: JsonValidationIssue[];
}

export interface JsonValidationRegistry {
  contributions: JsonValidationContribution[];
  issues: JsonValidationIssue[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function classifyUrl(
  url: string,
): { kind: JsonSchemaUrlKind } | { code: JsonValidationIssueCode; message: string } {
  if (/^https?:\/\//i.test(url)) {
    try {
      new URL(url);
    } catch (error) {
      ignoreCaughtError(
        'classify json schema url',
        error,
        'an unparseable schema url is the invalid-url issue returned to the caller',
      );
      return { code: 'invalid-url', message: `schema url is not a valid URL: ${url}` };
    }
    return { kind: 'remote' };
  }
  if (/^[a-z][a-z0-9+.-]*:/i.test(url) || url.startsWith('//')) {
    return {
      code: 'invalid-url',
      message: `schema url must be extension-relative or http(s): ${url}`,
    };
  }
  if (url.startsWith('/') || url.startsWith('\\') || /^[a-z]:[\\/]/i.test(url)) {
    return {
      code: 'url-escapes-extension',
      message: `schema url must stay inside the extension folder: ${url}`,
    };
  }
  const segments = url.replaceAll('\\', '/').split('/');
  let depth = 0;
  for (const segment of segments) {
    if (segment === '..') depth -= 1;
    else if (segment !== '' && segment !== '.') depth += 1;
    if (depth < 0) {
      return {
        code: 'url-escapes-extension',
        message: `schema url must stay inside the extension folder: ${url}`,
      };
    }
  }
  if (depth === 0) {
    return { code: 'invalid-url', message: `schema url names no file: ${url}` };
  }
  return { kind: 'extension-relative' };
}

function parseFileMatch(
  rawMatch: unknown,
  index: number,
): { patterns: string[] } | { code: JsonValidationIssueCode; message: string } {
  if (typeof rawMatch !== 'string' && !Array.isArray(rawMatch)) {
    return {
      code: 'missing-file-match',
      message: `jsonValidation entry ${index} is missing fileMatch`,
    };
  }
  const patterns: string[] = [];
  for (const pattern of Array.isArray(rawMatch) ? rawMatch : [rawMatch]) {
    if (typeof pattern !== 'string' || pattern.trim() === '') {
      return {
        code: 'invalid-file-match',
        message: `jsonValidation entry ${index} has an empty or non-string fileMatch pattern`,
      };
    }
    const trimmed = pattern.trim();
    if (!patterns.includes(trimmed)) patterns.push(trimmed);
  }
  if (patterns.length === 0) {
    return {
      code: 'invalid-file-match',
      message: `jsonValidation entry ${index} has an empty fileMatch list`,
    };
  }
  return { patterns };
}

function parseEntry(
  extensionId: string,
  entry: unknown,
  index: number,
): { contribution: JsonValidationContribution } | { issue: JsonValidationIssue } {
  const refuse = (code: JsonValidationIssueCode, message: string) => ({
    issue: { code, message, extensionId, index },
  });
  if (!isRecord(entry)) {
    return refuse('not-an-object', `jsonValidation entry ${index} must be an object`);
  }
  const match = parseFileMatch(entry.fileMatch, index);
  if ('code' in match) return refuse(match.code, match.message);
  const url = typeof entry.url === 'string' ? entry.url.trim() : '';
  if (url === '') return refuse('missing-url', `jsonValidation entry ${index} is missing url`);
  const classified = classifyUrl(url);
  if ('code' in classified) return refuse(classified.code, classified.message);
  return {
    contribution: { extensionId, fileMatch: match.patterns, url, urlKind: classified.kind },
  };
}

function contributionKey(contribution: JsonValidationContribution): string {
  return `${[...contribution.fileMatch].sort().join('\n')}\n${contribution.url}`;
}

/**
 * Parse one extension's `contributes.jsonValidation` value. A missing
 * contribution (`undefined`) is an empty, issue-free result; anything
 * present but malformed is refused by name, entry by entry, so one bad
 * entry never takes the valid ones down with it.
 */
export function parseJsonValidationContributions(
  extensionId: string,
  input: unknown,
): JsonValidationParseResult {
  const contributions: JsonValidationContribution[] = [];
  const issues: JsonValidationIssue[] = [];
  if (input === undefined) return { contributions, issues };
  if (!Array.isArray(input)) {
    issues.push({
      code: 'not-an-array',
      message: 'contributes.jsonValidation must be an array',
      extensionId,
    });
    return { contributions, issues };
  }
  const seen = new Set<string>();
  input.forEach((entry, index) => {
    const parsed = parseEntry(extensionId, entry, index);
    if ('issue' in parsed) {
      issues.push(parsed.issue);
      return;
    }
    const key = contributionKey(parsed.contribution);
    if (seen.has(key)) {
      issues.push({
        code: 'duplicate-contribution',
        message: `jsonValidation entry ${index} duplicates an earlier entry for ${parsed.contribution.url}`,
        extensionId,
        index,
      });
      return;
    }
    seen.add(key);
    contributions.push(parsed.contribution);
  });
  return { contributions, issues };
}

/**
 * Merge several extensions' `contributes.jsonValidation` values into
 * one registry, in the order given. An exact duplicate (same patterns
 * and same schema url) from a later extension is reported and the
 * first registration wins, so a file is never validated twice against
 * the identical schema.
 */
export function buildJsonValidationRegistry(
  entries: readonly { extensionId: string; jsonValidation: unknown }[],
): JsonValidationRegistry {
  const contributions: JsonValidationContribution[] = [];
  const issues: JsonValidationIssue[] = [];
  const seen = new Set<string>();
  for (const entry of entries) {
    const parsed = parseJsonValidationContributions(entry.extensionId, entry.jsonValidation);
    issues.push(...parsed.issues);
    for (const contribution of parsed.contributions) {
      const key = contributionKey(contribution);
      if (seen.has(key)) {
        issues.push({
          code: 'duplicate-contribution',
          message: `${entry.extensionId} duplicates an earlier jsonValidation entry for ${contribution.url}`,
          extensionId: entry.extensionId,
        });
        continue;
      }
      seen.add(key);
      contributions.push(contribution);
    }
  }
  return { contributions, issues };
}

const REGEX_SPECIAL = /[.+^$()|[\]\\]/g;

function globToRegExp(pattern: string): RegExp {
  let source = '';
  let i = 0;
  while (i < pattern.length) {
    const char = pattern[i] as string;
    if (char === '*') {
      if (pattern[i + 1] === '*') {
        // `**/` spans zero or more whole segments; a trailing `**`
        // spans everything left.
        if (pattern[i + 2] === '/') {
          source += '(?:.*/)?';
          i += 3;
        } else {
          source += '.*';
          i += 2;
        }
      } else {
        source += '[^/]*';
        i += 1;
      }
    } else if (char === '?') {
      source += '[^/]';
      i += 1;
    } else if (char === '{') {
      const close = pattern.indexOf('}', i + 1);
      if (close === -1) {
        source += '\\{';
        i += 1;
      } else {
        const alternatives = pattern
          .slice(i + 1, close)
          .split(',')
          .map((part) => part.replace(REGEX_SPECIAL, '\\$&').replaceAll('*', '[^/]*'));
        source += `(?:${alternatives.join('|')})`;
        i = close + 1;
      }
    } else {
      source += char.replace(REGEX_SPECIAL, '\\$&');
      i += 1;
    }
  }
  return new RegExp(`^${source}$`);
}

function normalizePath(path: string): string {
  return path.replaceAll('\\', '/').replace(/^\.\//, '').replace(/^\//, '');
}

/** True when one contributed `fileMatch` pattern matches `filePath`. */
export function matchesJsonValidationPattern(pattern: string, filePath: string): boolean {
  const path = normalizePath(filePath.trim());
  if (path === '') return false;
  const trimmed = pattern.trim().replaceAll('\\', '/');
  const anchored = trimmed.startsWith('/');
  const body = anchored ? trimmed.slice(1) : trimmed.replace(/^\.\//, '');
  if (body === '') return false;
  const regex = globToRegExp(body);
  if (anchored) return regex.test(path);
  if (!body.includes('/')) {
    const basename = path.slice(path.lastIndexOf('/') + 1);
    return regex.test(basename);
  }
  if (regex.test(path)) return true;
  if (anchored) return false;
  // Unanchored multi-segment patterns also match a segment-aligned
  // suffix, so `schemas/*.json` finds `a/schemas/x.json`.
  let slash = path.indexOf('/');
  while (slash !== -1) {
    if (regex.test(path.slice(slash + 1))) return true;
    slash = path.indexOf('/', slash + 1);
  }
  return false;
}

/** Every contribution whose patterns match `filePath`, registry order. */
export function jsonValidationForFile(
  contributions: readonly JsonValidationContribution[],
  filePath: string,
): JsonValidationContribution[] {
  return contributions.filter((contribution) =>
    contribution.fileMatch.some((pattern) => matchesJsonValidationPattern(pattern, filePath)),
  );
}

/**
 * The distinct schema urls applying to `filePath`, registry order —
 * the list a JSON language service loads for that file.
 */
export function jsonSchemaUrlsForFile(
  contributions: readonly JsonValidationContribution[],
  filePath: string,
): string[] {
  const urls: string[] = [];
  for (const contribution of jsonValidationForFile(contributions, filePath)) {
    if (!urls.includes(contribution.url)) urls.push(contribution.url);
  }
  return urls;
}

/**
 * Resolve a contribution's schema url against the extension folder
 * (a path or URI). Remote urls resolve to themselves; relative urls
 * join onto the folder with `.`/`..` segments folded (the parser has
 * already refused anything escaping the folder).
 */
export function resolveJsonSchemaUrl(
  contribution: JsonValidationContribution,
  extensionFolder: string,
): string {
  if (contribution.urlKind === 'remote') return contribution.url;
  const base = extensionFolder.replaceAll('\\', '/').replace(/\/+$/, '');
  const segments = base === '' ? [] : base.split('/');
  for (const segment of contribution.url.replaceAll('\\', '/').split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') segments.pop();
    else segments.push(segment);
  }
  return segments.join('/');
}

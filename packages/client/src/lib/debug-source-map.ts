/**
 * Debug source-path mapping (VS Code parity §12, PLAN 45): the pure
 * engine behind launch.json `sourceFileMap` / `sourceMapPathOverrides`
 * and `outFiles`. When a debug adapter reports a generated file (or a
 * breakpoint is set in a source file), these mappings translate
 * between the generated path the runtime knows and the source path
 * the editor shows. Wiring the result into the adapter and the
 * loaded-scripts view remains; nothing here talks to an adapter.
 *
 * Fail-closed with named issues: an empty side, an unresolved
 * `${...}` variable (substitution is debug-launch's job — a mapping
 * that still carries one was never substituted), more than one `*`
 * wildcard, a wildcard on only one side, or a duplicate `from` is
 * reported and that mapping never matches, rather than silently
 * rewriting a path to somewhere wrong.
 *
 * Matching, mirroring the node/chrome debuggers:
 * - No wildcard: `from` matches the path itself or a whole leading
 *   path segment (`/app/dist` matches `/app/dist/a.js`, never
 *   `/app/dist2/a.js`); the remainder is appended to `to`.
 * - One `*` on each side: the literal prefix and suffix around `*`
 *   must both match; the captured middle (which may contain `/`)
 *   replaces the `*` in `to` (`webpack:///./*` -> `/src/*`).
 * - When several mappings match, the longest literal prefix wins
 *   (most specific), then the longest `from`, then declaration
 *   order — deterministic, never map-iteration luck.
 * Paths are compared after normalisation: backslashes become
 * slashes, duplicate slashes and `.` segments collapse, `..`
 * resolves lexically (never above the root), a trailing slash is
 * dropped, and a Windows drive letter is upper-cased. Comparison is
 * otherwise case-sensitive, like the filesystems debuggers run on.
 */

export interface SourcePathMapping {
  /** Generated-side pattern, e.g. `/app/dist` or `webpack:///./*`. */
  from: string;
  /** Source-side replacement, e.g. `/home/me/src` or `/home/me/src/*`. */
  to: string;
}

export interface SourceMapIssue {
  code:
    | 'empty-from'
    | 'empty-to'
    | 'unresolved-variable'
    | 'multiple-wildcards'
    | 'wildcard-mismatch'
    | 'duplicate-from'
    | 'empty-out-file-pattern';
  message: string;
  from?: string | undefined;
}

export interface SourcePathResolution {
  /** The translated path. */
  path: string;
  /** The mapping that produced it, as declared. */
  mapping: SourcePathMapping;
}

/** Normalise a debug path for comparison; see module doc. */
export function normalizeDebugPath(path: string): string {
  const slashed = path.trim().replaceAll('\\', '/');
  const drive = /^([a-zA-Z]):(?=\/|$)/.exec(slashed);
  const scheme = drive ? null : /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//.exec(slashed);
  let rest = slashed;
  let prefix = '';
  if (drive) {
    prefix = `${(drive[1] ?? '').toUpperCase()}:`;
    rest = slashed.slice(2);
  } else if (scheme) {
    prefix = `${scheme[1] ?? ''}://`;
    rest = slashed.slice(prefix.length);
  }
  const absolute = rest.startsWith('/');
  const segments: string[] = [];
  for (const segment of rest.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      if (segments.length > 0 && segments[segments.length - 1] !== '..') {
        segments.pop();
      } else if (!absolute && !prefix) {
        segments.push('..');
      }
      continue;
    }
    segments.push(segment);
  }
  const joined = segments.join('/');
  if (prefix && !scheme) return joined ? `${prefix}/${joined}` : `${prefix}/`;
  if (scheme) return joined ? `${prefix}${joined}` : prefix;
  if (absolute) return joined ? `/${joined}` : '/';
  return joined === '' ? '.' : joined;
}

function wildcardCount(value: string): number {
  return value.split('*').length - 1;
}

function mappingIssues(mapping: SourcePathMapping): SourceMapIssue[] {
  const issues: SourceMapIssue[] = [];
  const from = mapping.from.trim();
  const to = mapping.to.trim();
  if (from === '') {
    issues.push({ code: 'empty-from', message: 'Source path mapping has an empty "from".' });
  }
  if (to === '') {
    issues.push({
      code: 'empty-to',
      message: `Source path mapping "${from}" has an empty "to".`,
      from: from || undefined,
    });
  }
  if (from.includes('${') || to.includes('${')) {
    issues.push({
      code: 'unresolved-variable',
      message: `Source path mapping "${from}" still contains an unresolved variable.`,
      from: from || undefined,
    });
  }
  const fromWild = wildcardCount(from);
  const toWild = wildcardCount(to);
  if (fromWild > 1 || toWild > 1) {
    issues.push({
      code: 'multiple-wildcards',
      message: `Source path mapping "${from}" has more than one "*" wildcard.`,
      from: from || undefined,
    });
  } else if (fromWild !== toWild) {
    issues.push({
      code: 'wildcard-mismatch',
      message: `Source path mapping "${from}" has a "*" on only one side.`,
      from: from || undefined,
    });
  }
  return issues;
}

/** Validate a mapping set; every problem is named, none is dropped. */
export function validateSourcePathMappings(
  mappings: readonly SourcePathMapping[],
): SourceMapIssue[] {
  const issues: SourceMapIssue[] = [];
  const seen = new Set<string>();
  for (const mapping of mappings) {
    issues.push(...mappingIssues(mapping));
    const key = normalizeDebugPath(mapping.from);
    if (mapping.from.trim() !== '' && seen.has(key)) {
      issues.push({
        code: 'duplicate-from',
        message: `Source path mapping "${mapping.from.trim()}" is declared more than once.`,
        from: mapping.from.trim(),
      });
    }
    seen.add(key);
  }
  return issues;
}

interface Match {
  result: string;
  literalPrefix: number;
  fromLength: number;
  index: number;
  mapping: SourcePathMapping;
}

function matchMapping(
  normalizedPath: string,
  mapping: SourcePathMapping,
  index: number,
  reverse: boolean,
): Match | null {
  if (mappingIssues(mapping).length > 0) return null;
  const pattern = normalizeDebugPath(reverse ? mapping.to : mapping.from);
  const replacement = normalizeDebugPath(reverse ? mapping.from : mapping.to);
  const star = pattern.indexOf('*');
  if (star === -1) {
    if (normalizedPath === pattern) {
      return {
        result: replacement,
        literalPrefix: pattern.length,
        fromLength: pattern.length,
        index,
        mapping,
      };
    }
    const boundary = pattern.endsWith('/') ? pattern : `${pattern}/`;
    if (!normalizedPath.startsWith(boundary)) return null;
    const remainder = normalizedPath.slice(boundary.length);
    const base = replacement.endsWith('/') ? replacement.slice(0, -1) : replacement;
    return {
      result: remainder ? `${base}/${remainder}` : base,
      literalPrefix: pattern.length,
      fromLength: pattern.length,
      index,
      mapping,
    };
  }
  const prefix = pattern.slice(0, star);
  const suffix = pattern.slice(star + 1);
  if (!normalizedPath.startsWith(prefix) || !normalizedPath.endsWith(suffix)) return null;
  if (normalizedPath.length < prefix.length + suffix.length) return null;
  const captured = normalizedPath.slice(
    prefix.length,
    suffix === '' ? undefined : normalizedPath.length - suffix.length,
  );
  return {
    result: normalizeDebugPath(replacement.replace('*', captured)),
    literalPrefix: prefix.length,
    fromLength: pattern.length,
    index,
    mapping,
  };
}

function resolve(
  path: string,
  mappings: readonly SourcePathMapping[],
  reverse: boolean,
): SourcePathResolution | null {
  const normalizedPath = normalizeDebugPath(path);
  let best: Match | null = null;
  mappings.forEach((mapping, index) => {
    const match = matchMapping(normalizedPath, mapping, index, reverse);
    if (!match) return;
    if (
      !best ||
      match.literalPrefix > best.literalPrefix ||
      (match.literalPrefix === best.literalPrefix && match.fromLength > best.fromLength)
    ) {
      best = match;
    }
  });
  return best ? { path: (best as Match).result, mapping: (best as Match).mapping } : null;
}

/**
 * Translate a generated path (as the runtime/adapter reports it) to
 * the source path the editor should open, or null when no valid
 * mapping applies — the caller then shows the generated path as-is.
 */
export function resolveSourcePath(
  generatedPath: string,
  mappings: readonly SourcePathMapping[],
): SourcePathResolution | null {
  return resolve(generatedPath, mappings, false);
}

/**
 * Translate a source path (where the user set a breakpoint) back to
 * the generated path the adapter expects, or null when unmapped.
 */
export function resolveGeneratedPath(
  sourcePath: string,
  mappings: readonly SourcePathMapping[],
): SourcePathResolution | null {
  return resolve(sourcePath, mappings, true);
}

function globToRegExp(pattern: string): RegExp {
  let source = '^';
  let i = 0;
  while (i < pattern.length) {
    const char = pattern[i] ?? '';
    if (char === '*') {
      if (pattern[i + 1] === '*') {
        // `**/` spans zero or more whole segments; a bare `**` spans all.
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
    } else {
      source += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
      i += 1;
    }
  }
  return new RegExp(`${source}$`);
}

/** Validate `outFiles` glob patterns; empty/unresolved ones are named. */
export function validateOutFilePatterns(patterns: readonly string[]): SourceMapIssue[] {
  const issues: SourceMapIssue[] = [];
  for (const pattern of patterns) {
    const trimmed = pattern.trim();
    if (trimmed === '' || trimmed === '!') {
      issues.push({
        code: 'empty-out-file-pattern',
        message: 'An outFiles pattern is empty.',
      });
    } else if (trimmed.includes('${')) {
      issues.push({
        code: 'unresolved-variable',
        message: `outFiles pattern "${trimmed}" still contains an unresolved variable.`,
        from: trimmed,
      });
    }
  }
  return issues;
}

/**
 * Whether a generated file is covered by `outFiles`: `*` stays within
 * a segment, `**` spans segments, `?` is one non-separator character,
 * and a leading `!` negates. The last matching pattern decides, so a
 * later `!` exclusion overrides an earlier include (and vice versa).
 * Invalid patterns never match.
 */
export function matchesOutFiles(generatedPath: string, patterns: readonly string[]): boolean {
  const normalizedPath = normalizeDebugPath(generatedPath);
  let matched = false;
  for (const pattern of patterns) {
    const trimmed = pattern.trim();
    if (trimmed === '' || trimmed === '!' || trimmed.includes('${')) continue;
    const negated = trimmed.startsWith('!');
    const glob = normalizeDebugPath(negated ? trimmed.slice(1) : trimmed);
    if (globToRegExp(glob).test(normalizedPath)) matched = !negated;
  }
  return matched;
}

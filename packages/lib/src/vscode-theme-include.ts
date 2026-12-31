/**
 * VS Code colour-theme `include` inheritance + JSONC parsing
 * (parity §17, PLAN row 50): a theme document may name a base theme
 * with `"include": "./base.json"` and override only what differs —
 * most bundled/extension themes are built this way, so importing the
 * child alone silently loses every base colour. Theme files are
 * also JSONC (comments + trailing commas), which plain JSON.parse
 * refuses. Sibling slices cover export, per-theme customisations
 * and semantic token colours; include resolution was the remaining
 * import gap.
 *
 * Merge semantics follow VS Code: the including (child) document
 * wins per key for `colors` and `semanticTokenColors`, child
 * `tokenColors` rules append after the base rules (later rules win
 * for a scope), and scalar fields (`name`, `type`,
 * `semanticHighlighting`, …) come from the child when present,
 * else the base. The `include` key itself never survives.
 *
 * Pure and fail-closed with named issues: a missing include target,
 * an include cycle, an absolute/URL include, an include escaping
 * the imported file set, a non-string include, an unparseable
 * (JSONC) document and a wrongly-typed `colors` / `tokenColors` /
 * `semanticTokenColors` field are each named in `issues`; the
 * resolvable remainder still merges, nothing is guessed.
 */
import { ignoreCaughtError } from './caught-error/ignore-caught-error';

export interface VscodeThemeIncludeIssue {
  code:
    | 'missing-entry'
    | 'parse-error'
    | 'include-not-string'
    | 'include-not-relative'
    | 'include-escapes-import'
    | 'missing-include'
    | 'include-cycle'
    | 'include-too-deep'
    | 'invalid-field';
  message: string;
  /** Import-relative path the issue is about, when one applies. */
  path?: string | undefined;
}

export interface ResolvedVscodeTheme {
  /** Merged theme document, or null when the entry itself is unusable. */
  doc: Record<string, unknown> | null;
  /** Files merged, entry first, deepest base last. */
  chain: string[];
  issues: VscodeThemeIncludeIssue[];
}

/** Deepest include chain followed before refusing by name. */
export const VSCODE_THEME_INCLUDE_MAX_DEPTH = 16;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Parse a VS Code theme document as JSONC: `//` and block comments
 * plus trailing commas are accepted, comment markers inside strings
 * are preserved. Returns the parsed value, or null when the text is
 * not parseable JSONC at all.
 */
/** Index just past the string starting at `start`, or -1 if unterminated. */
function stringEnd(text: string, start: number): number {
  let j = start + 1;
  while (j < text.length) {
    if (text[j] === '\\') j += 2;
    else if (text[j] === '"') return j + 1;
    else j += 1;
  }
  return -1;
}

/** True when the comma at `at` is trailing (next token closes a container). */
function isTrailingComma(text: string, at: number): boolean {
  let j = at + 1;
  while (j < text.length && /\s/.test(text[j] as string)) j += 1;
  return text[j] === '}' || text[j] === ']';
}

export function parseVscodeThemeJsonc(text: string): unknown {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const ch = text[i] as string;
    const next = text[i + 1] ?? '';
    if (ch === '"') {
      const end = stringEnd(text, i);
      if (end === -1) return null;
      out += text.slice(i, end);
      i = end;
    } else if (ch === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i += 1;
    } else if (ch === '/' && next === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end === -1) return null;
      // Keep newlines so line structure (and errors) stay sane.
      out += text.slice(i, end + 2).replace(/[^\n]/g, ' ');
      i = end + 2;
    } else if (ch === ',') {
      if (!isTrailingComma(text, i)) out += ch;
      i += 1;
    } else {
      out += ch;
      i += 1;
    }
  }
  try {
    return JSON.parse(out) as unknown;
  } catch (error) {
    ignoreCaughtError(
      'parse vscode theme jsonc',
      error,
      'an unparseable theme document resolves to null and is named as a parse-error issue by the caller',
    );
    return null;
  }
}

/** Normalise an import-relative path; null when it escapes the root. */
export function normaliseVscodeThemePath(path: string): string | null {
  const parts: string[] = [];
  for (const segment of path.replace(/\\/g, '/').split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      if (parts.length === 0) return null;
      parts.pop();
    } else {
      parts.push(segment);
    }
  }
  return parts.join('/');
}

function dirOf(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? '' : path.slice(0, slash);
}

/** Index the import file set by normalised path. */
function indexFiles(files: Record<string, string>): Map<string, string> {
  const index = new Map<string, string>();
  for (const [name, text] of Object.entries(files)) {
    const normalised = normaliseVscodeThemePath(name);
    if (normalised) index.set(normalised, text);
  }
  return index;
}

/**
 * Resolve one include reference against the including file.
 * Returns the normalised target path, or the issue refusing it.
 */
function resolveIncludePath(
  fromPath: string,
  include: unknown,
): { path: string } | { issue: VscodeThemeIncludeIssue } {
  if (typeof include !== 'string' || include.trim() === '') {
    return {
      issue: {
        code: 'include-not-string',
        message: `Theme include in ${fromPath} is not a non-empty string`,
        path: fromPath,
      },
    };
  }
  const ref = include.trim();
  if (/^[a-z][a-z0-9+.-]*:/i.test(ref) || ref.startsWith('/') || ref.startsWith('\\')) {
    return {
      issue: {
        code: 'include-not-relative',
        message: `Theme include in ${fromPath} is not a relative path: ${ref}`,
        path: fromPath,
      },
    };
  }
  const dir = dirOf(fromPath);
  const target = normaliseVscodeThemePath(dir ? `${dir}/${ref}` : ref);
  if (target === null || target === '') {
    return {
      issue: {
        code: 'include-escapes-import',
        message: `Theme include in ${fromPath} escapes the imported files: ${ref}`,
        path: fromPath,
      },
    };
  }
  return { path: target };
}

/** Merge a resolved base document under its including child. */
function mergeThemeDocs(
  base: Record<string, unknown>,
  child: Record<string, unknown>,
  childPath: string,
  issues: VscodeThemeIncludeIssue[],
): Record<string, unknown> {
  const merged: Record<string, unknown> = { ...base, ...child };
  delete merged.include;
  for (const field of ['colors', 'semanticTokenColors'] as const) {
    const baseValue = base[field];
    const childValue = child[field];
    if (childValue !== undefined && !isRecord(childValue)) {
      issues.push({
        code: 'invalid-field',
        message: `Theme ${field} in ${childPath} is not an object`,
        path: childPath,
      });
    }
    if (isRecord(baseValue) || isRecord(childValue)) {
      merged[field] = {
        ...(isRecord(baseValue) ? baseValue : {}),
        ...(isRecord(childValue) ? childValue : {}),
      };
    } else if (childValue !== undefined) {
      delete merged[field];
    }
  }
  const baseRules = base.tokenColors;
  const childRules = child.tokenColors;
  if (childRules !== undefined && !Array.isArray(childRules)) {
    issues.push({
      code: 'invalid-field',
      message: `Theme tokenColors in ${childPath} is not an array`,
      path: childPath,
    });
  }
  if (Array.isArray(baseRules) || Array.isArray(childRules)) {
    merged.tokenColors = [
      ...(Array.isArray(baseRules) ? baseRules : []),
      ...(Array.isArray(childRules) ? childRules : []),
    ];
  } else if (childRules !== undefined) {
    delete merged.tokenColors;
  }
  return merged;
}

/**
 * Resolve a theme entry file against the imported file set,
 * following `include` chains and merging each base under its
 * child. `files` maps import-relative paths to document text
 * (JSONC accepted); `entryPath` names the theme to import.
 */
export function resolveVscodeThemeInclude(
  entryPath: string,
  files: Record<string, string>,
): ResolvedVscodeTheme {
  const index = indexFiles(files);
  const issues: VscodeThemeIncludeIssue[] = [];
  const chain: string[] = [];

  const entry = normaliseVscodeThemePath(entryPath);
  if (!entry || !index.has(entry)) {
    return {
      doc: null,
      chain,
      issues: [
        {
          code: 'missing-entry',
          message: `Theme entry not in imported files: ${entryPath}`,
          path: entryPath,
        },
      ],
    };
  }

  const resolve = (path: string, seen: string[]): Record<string, unknown> | null => {
    const text = index.get(path) as string;
    const parsed = parseVscodeThemeJsonc(text);
    if (!isRecord(parsed)) {
      issues.push({
        code: 'parse-error',
        message: `Theme document is not a JSONC object: ${path}`,
        path,
      });
      return null;
    }
    chain.push(path);
    if (!('include' in parsed)) {
      // Still validate field shapes so a lone theme reports them.
      return mergeThemeDocs({}, parsed, path, issues);
    }
    const target = resolveIncludePath(path, parsed.include);
    if ('issue' in target) {
      issues.push(target.issue);
      return mergeThemeDocs({}, parsed, path, issues);
    }
    if (seen.includes(target.path)) {
      issues.push({
        code: 'include-cycle',
        message: `Theme include cycle: ${[...seen, target.path].join(' -> ')}`,
        path: target.path,
      });
      return mergeThemeDocs({}, parsed, path, issues);
    }
    if (seen.length >= VSCODE_THEME_INCLUDE_MAX_DEPTH) {
      issues.push({
        code: 'include-too-deep',
        message: `Theme include chain deeper than ${VSCODE_THEME_INCLUDE_MAX_DEPTH} at ${path}`,
        path,
      });
      return mergeThemeDocs({}, parsed, path, issues);
    }
    if (!index.has(target.path)) {
      issues.push({
        code: 'missing-include',
        message: `Theme include target not in imported files: ${target.path} (from ${path})`,
        path: target.path,
      });
      return mergeThemeDocs({}, parsed, path, issues);
    }
    const base = resolve(target.path, [...seen, target.path]);
    if (!base) return mergeThemeDocs({}, parsed, path, issues);
    return mergeThemeDocs(base, parsed, path, issues);
  };

  const doc = resolve(entry, [entry]);
  return { doc, chain, issues };
}

/**
 * Normalised paths some parseable theme document in the set
 * includes — those files are bases, not import entries, so an
 * import bundle yields the including child whichever order the
 * files arrive in.
 */
export function vscodeThemeIncludeTargets(files: Record<string, string>): Set<string> {
  const targets = new Set<string>();
  for (const [name, text] of Object.entries(files)) {
    const path = normaliseVscodeThemePath(name);
    if (!path) continue;
    const parsed = parseVscodeThemeJsonc(text);
    if (!isRecord(parsed) || !('include' in parsed)) continue;
    const target = resolveIncludePath(path, parsed.include);
    if ('path' in target) targets.add(target.path);
  }
  return targets;
}

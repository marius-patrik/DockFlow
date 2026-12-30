import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
/**
 * `explorer.fileNesting.*`: related files nest under a parent file in
 * Explorer (e.g. `app.js` + `app.d.ts` under `app.ts`). Pure engine:
 * parse the pattern setting, then group one directory listing.
 *
 * Pattern text format (a JSON object string is also accepted; the
 * legacy `parent = child` spelling parses too, matching
 * `parse-file-nesting-patterns`, the live FileTree consumer):
 *   `*.ts: ${capture}.js, ${capture}.d.ts; package.json: package-lock.json`
 * Entries separated by `;`, child patterns comma-separated, `${capture}`
 * expands to whatever the parent pattern's `*` matched.
 */

export interface FileNestingPattern {
  parent: string;
  children: string[];
}

export interface NestableEntry {
  name: string;
  type: 'file' | 'directory';
}

export interface NestedExplorerEntry<T extends NestableEntry> {
  entry: T;
  children: T[];
}

/** VS Code's shipped `explorer.fileNesting.patterns`, flattened; the
 * schema/defaults value (superset of the colon and equals spellings'
 * pattern sets, both of which the parsers accept). */
export const DEFAULT_FILE_NESTING_PATTERNS =
  '*.ts = ${capture}.js, ${capture}.d.ts, ${capture}.js.map; ' +
  '*.js = ${capture}.js.map, ${capture}.min.js, ${capture}.d.ts; ' +
  '*.jsx = ${capture}.js; *.tsx = ${capture}.ts; ' +
  'tsconfig.json = tsconfig.*.json; ' +
  'package.json = package-lock.json, yarn.lock, pnpm-lock.yaml, bun.lockb; ' +
  '*.css = ${capture}.css.map; *.scss = ${capture}.css; ' +
  '*.sass = ${capture}.css; *.less = ${capture}.css; ' +
  '.env = .env.*; *.md = ${capture}.html';

function cleanPatterns(raw: Iterable<readonly [unknown, unknown]>): FileNestingPattern[] {
  const patterns: FileNestingPattern[] = [];
  for (const [parent, children] of raw) {
    if (typeof parent !== 'string' || !parent.trim()) continue;
    const list = (Array.isArray(children) ? children : [children])
      .filter((child): child is string => typeof child === 'string')
      .map((child) => child.trim())
      .filter(Boolean);
    if (list.length > 0) patterns.push({ parent: parent.trim(), children: list });
  }
  return patterns;
}

export function parseFileNestingPatterns(value: unknown): FileNestingPattern[] {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return cleanPatterns(Object.entries(value as Record<string, unknown>));
  }
  if (typeof value !== 'string' || !value.trim()) return [];
  const trimmed = value.trim();
  if (trimmed.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return cleanPatterns(Object.entries(parsed as Record<string, unknown>));
      }
    } catch (error) {
      ignoreCaughtError(
        'parse file nesting patterns',
        error,
        'a non-JSON nesting setting reads as no patterns',
      );
      return [];
    }
    return [];
  }
  return cleanPatterns(
    trimmed.split(';').map((segment) => {
      const sep = segment.search(/[=:]/);
      if (sep === -1) return ['', []] as const;
      return [segment.slice(0, sep), segment.slice(sep + 1).split(',')] as const;
    }),
  );
}

/** Match a name against a `*` glob; returns the capture or null. */
function globCapture(pattern: string, name: string): string | null {
  const star = pattern.indexOf('*');
  if (star === -1) return pattern === name ? '' : null;
  const prefix = pattern.slice(0, star);
  const suffix = pattern.slice(star + 1);
  if (name.length < prefix.length + suffix.length) return null;
  if (!name.startsWith(prefix) || !name.endsWith(suffix)) return null;
  return name.slice(prefix.length, name.length - suffix.length);
}

export function nestExplorerEntries<T extends NestableEntry>(
  entries: readonly T[],
  patterns: readonly FileNestingPattern[],
): NestedExplorerEntry<T>[] {
  if (patterns.length === 0) return entries.map((entry) => ({ entry, children: [] }));
  const files = entries.filter((entry) => entry.type === 'file');
  const childrenOf = new Map<T, T[]>();
  const claimed = new Set<T>();
  for (const parent of files) {
    for (const pattern of patterns) {
      const capture = globCapture(pattern.parent, parent.name);
      if (capture === null) continue;
      for (const childPattern of pattern.children) {
        const wanted = childPattern.replaceAll('${capture}', capture);
        for (const candidate of files) {
          if (candidate === parent || claimed.has(candidate)) continue;
          if (globCapture(wanted, candidate.name) === null) continue;
          claimed.add(candidate);
          const list = childrenOf.get(parent) ?? [];
          list.push(candidate);
          childrenOf.set(parent, list);
        }
      }
    }
  }
  // A parent with children is never itself nested away.
  for (const parent of childrenOf.keys()) {
    claimed.delete(parent);
    for (const list of childrenOf.values()) {
      const index = list.indexOf(parent);
      if (index !== -1) list.splice(index, 1);
    }
  }
  const order = new Map(entries.map((entry, index) => [entry, index]));
  for (const list of childrenOf.values()) {
    list.sort((a, b) => (order.get(a) ?? 0) - (order.get(b) ?? 0));
  }
  return entries
    .filter((entry) => !claimed.has(entry))
    .map((entry) => ({ entry, children: childrenOf.get(entry) ?? [] }));
}

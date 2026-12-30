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

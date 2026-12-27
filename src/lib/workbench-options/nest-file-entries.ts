import type { FileNestingPattern } from './parse-file-nesting-patterns';

export interface NestableEntry {
  name: string;
  type: 'file' | 'directory';
}

export interface NestedEntry<T extends NestableEntry> {
  entry: T;
  nested: NestedEntry<T>[];
}

/** Glob match over a basename; returns the `*` capture, or null. */
function globCapture(pattern: string, name: string): string | null {
  let source = '';
  let captured = false;
  for (const char of pattern) {
    if (char === '*') {
      source += captured ? '[^/]*' : '([^/]*)';
      captured = true;
    } else if (char === '?') {
      source += '[^/]';
    } else {
      source += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  const match = new RegExp(`^${source}$`).exec(name);
  if (!match) return null;
  return captured ? (match[1] ?? '') : '';
}

/**
 * Group sibling files under nesting parents. A file matching a parent
 * glob adopts sibling files matching its expanded child globs; nesting
 * chains (a.ts > a.js > a.js.map), a parent never adopts itself, and
 * directories pass through untouched. Input order is preserved.
 */
export function nestFileEntries<T extends NestableEntry>(
  entries: readonly T[],
  patterns: readonly FileNestingPattern[],
): NestedEntry<T>[] {
  const parentOf = new Map<T, T>();
  for (const entry of entries) {
    if (entry.type !== 'file' || parentOf.has(entry)) continue;
    for (const pattern of patterns) {
      const capture = globCapture(pattern.parent, entry.name);
      if (capture === null) continue;
      for (const sibling of entries) {
        if (sibling === entry || sibling.type !== 'file' || parentOf.has(sibling)) continue;
        const matches = pattern.children.some((child) => {
          const expanded = child.split('${capture}').join(capture);
          return globCapture(expanded, sibling.name) !== null;
        });
        if (matches) parentOf.set(sibling, entry);
      }
    }
  }
  const nodeOf = new Map<T, NestedEntry<T>>(
    entries.map((entry) => [entry, { entry, nested: [] }]),
  );
  const roots: NestedEntry<T>[] = [];
  for (const entry of entries) {
    const node = nodeOf.get(entry);
    if (!node) continue;
    const parent = parentOf.get(entry);
    const parentNode = parent ? nodeOf.get(parent) : undefined;
    if (parentNode) parentNode.nested.push(node);
    else roots.push(node);
  }
  return roots;
}

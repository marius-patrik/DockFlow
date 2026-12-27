/**
 * `files.exclude` glob matching for the Explorer tree.
 *
 * The setting is a comma-separated glob list (VS Code uses an object;
 * Dockflow settings are scalar, like `search.exclude`). Semantics:
 * `**/ ` matches at any depth, `; /**` matches everything under a folder,
 * `*` matches within one path segment, `?` one non-separator character,
 * and a pattern with no slash matches the basename at any depth.
 * Matching is against the workspace-relative POSIX path.
 */
export function parseFilesExclude(value: unknown): string[] {
  if (typeof value !== 'string') return [];
  return value
    .split(',')
    .map((pattern) => pattern.trim().replace(/^\.\//, '').replace(/\/+$/, ''))
    .filter((pattern) => pattern.length > 0)
    .slice(0, 64);
}

function globToRegExp(pattern: string): RegExp {
  let source = '';
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i];
    if (char === '*') {
      if (pattern[i + 1] === '*') {
        // `**/` = zero or more leading segments; bare `**` = anything.
        if (pattern[i + 2] === '/') {
          source += '(?:.*/)?';
          i += 2;
        } else {
          source += '.*';
          i += 1;
        }
      } else {
        source += '[^/]*';
      }
    } else if (char === '?') {
      source += '[^/]';
    } else {
      source += char?.replace(/[.+^${}()|[\]\\]/g, '\\$&') ?? '';
    }
  }
  return new RegExp(`^${source}$`);
}

export function isExcludedPath(path: string, patterns: readonly string[]): boolean {
  if (patterns.length === 0 || !path) return false;
  const basename = path.split('/').pop() ?? path;
  for (const pattern of patterns) {
    const target = pattern.includes('/') ? path : basename;
    if (globToRegExp(pattern).test(target)) return true;
    // A folder pattern also hides everything beneath it.
    if (pattern.includes('/') && globToRegExp(`${pattern}/**`).test(path)) return true;
  }
  return false;
}

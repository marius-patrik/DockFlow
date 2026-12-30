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

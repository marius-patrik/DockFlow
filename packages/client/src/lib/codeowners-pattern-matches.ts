function globToRegExp(glob: string): RegExp {
  let source = '';
  for (let index = 0; index < glob.length; index += 1) {
    const char = glob[index] as string;
    if (char === '*') {
      if (glob[index + 1] === '*') {
        // `**/` matches zero or more directories; bare `**` matches all.
        if (glob[index + 2] === '/') {
          source += '(?:.*/)?';
          index += 2;
        } else {
          source += '.*';
          index += 1;
        }
      } else {
        source += '[^/]*';
      }
    } else if (char === '?') {
      source += '[^/]';
    } else {
      source += char.replace(/[.+^${}()|[\]\\]/g, '\\$&');
    }
  }
  return new RegExp(`^${source}$`);
}

/**
 * CODEOWNERS pattern matching, following GitHub's gitignore-like rules:
 * a pattern without a slash matches the basename at any depth, a
 * trailing slash matches everything under that directory, a leading
 * slash anchors to the repository root, `*` stays within one path
 * segment and `**` crosses segments.
 */
export function codeownersPatternMatches(pattern: string, path: string): boolean {
  const cleanPath = path.replace(/^\/+/, '');
  let cleanPattern = pattern.trim();
  if (!cleanPattern) return false;
  const directoryOnly = cleanPattern.endsWith('/');
  if (directoryOnly) cleanPattern = cleanPattern.slice(0, -1);
  const anchored = cleanPattern.startsWith('/');
  if (anchored) cleanPattern = cleanPattern.slice(1);
  if (!cleanPattern) return false;

  const hasSlash = cleanPattern.includes('/');
  const candidates = directoryOnly
    ? // The pattern names a directory: match any ancestor directory.
      cleanPath
        .split('/')
        .slice(0, -1)
        .map((_, index, parts) => parts.slice(0, index + 1).join('/'))
    : [cleanPath];

  for (const candidate of candidates) {
    if (!hasSlash && !anchored) {
      const basename = candidate.split('/').at(-1) ?? candidate;
      if (globToRegExp(cleanPattern).test(basename)) return true;
      // A bare name also matches a directory of that name at any depth.
      if (
        directoryOnly &&
        candidate.split('/').some((part) => globToRegExp(cleanPattern).test(part))
      ) {
        return true;
      }
      continue;
    }
    if (globToRegExp(cleanPattern).test(candidate)) return true;
    if (!anchored && globToRegExp(`**/${cleanPattern}`).test(candidate)) return true;
  }
  return false;
}

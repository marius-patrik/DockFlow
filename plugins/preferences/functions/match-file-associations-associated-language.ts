import type { FileAssociation } from './match-file-associations';

function globToRegExp(pattern: string): RegExp {
  let source = '';
  for (let i = 0; i < pattern.length; i++) {
    const char = pattern[i];
    if (char === '*') {
      if (pattern[i + 1] === '*') {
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

/**
 * Language associated with `path`, or null. A pattern without `/`
 * matches the file name at any depth; a pattern with `/` matches the
 * full path with an implied leading `**\/` unless it already starts
 * with `/` or `**\/`. Later entries win.
 */
export function associatedLanguage(
  path: string,
  associations: readonly FileAssociation[],
): string | null {
  if (!path || associations.length === 0) return null;
  const basename = path.split('/').pop() ?? path;
  let language: string | null = null;
  for (const { pattern, language: candidate } of associations) {
    if (!pattern.includes('/')) {
      if (globToRegExp(pattern).test(basename)) language = candidate;
    } else {
      const rooted =
        pattern.startsWith('/') || pattern.startsWith('**/') ? pattern : `**/${pattern}`;
      if (globToRegExp(rooted).test(path) || globToRegExp(rooted).test(`/${path}`)) {
        language = candidate;
      }
    }
  }
  return language;
}

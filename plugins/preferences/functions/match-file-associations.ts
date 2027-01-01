import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { EDITOR_LANGUAGES } from '@dockflow/lib/editor-status';

/**
 * `files.associations` glob -> language mapping for the editor
 * (.agents/requirements/vscode-settings-batch2.md). VS Code uses an object;
 * Dockflow settings are scalar, so the text form is
 * `*.foo: json; **\/Dockerfile.*: dockerfile` and a JSON object string
 * is accepted verbatim. Later entries win. Junk is dropped.
 */
export interface FileAssociation {
  pattern: string;
  language: string;
}

export const KNOWN_LANGUAGES: ReadonlySet<string> = new Set(EDITOR_LANGUAGES);

export function parseFileAssociations(value: unknown): FileAssociation[] {
  const entries: [string, unknown][] = [];
  if (typeof value === 'string' && value.trim().startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        entries.push(...Object.entries(parsed as Record<string, unknown>));
      }
    } catch (error) {
      ignoreCaughtError(
        'parse file associations',
        error,
        'a non-JSON association setting reads as no associations',
      );
      return [];
    }
  } else if (typeof value === 'string') {
    for (const segment of value.split(';')) {
      const colon = segment.indexOf(':');
      if (colon < 0) continue;
      entries.push([segment.slice(0, colon), segment.slice(colon + 1)]);
    }
  } else if (value && typeof value === 'object' && !Array.isArray(value)) {
    entries.push(...Object.entries(value as Record<string, unknown>));
  }
  const associations: FileAssociation[] = [];
  for (const [rawPattern, rawLanguage] of entries) {
    const pattern = rawPattern.trim().replace(/^\.\//, '');
    const language = typeof rawLanguage === 'string' ? rawLanguage.trim() : '';
    if (!pattern || pattern.length > 256 || !KNOWN_LANGUAGES.has(language)) continue;
    associations.push({ pattern, language });
  }
  return associations.slice(0, 128);
}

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

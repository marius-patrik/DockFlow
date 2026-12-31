import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { type FileAssociation, KNOWN_LANGUAGES } from './match-file-associations';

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

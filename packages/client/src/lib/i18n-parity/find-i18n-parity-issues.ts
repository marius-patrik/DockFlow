import { flattenTranslations, type TranslationTree } from './flatten-translations';

export interface I18nParityIssue {
  locale: string;
  key: string;
  kind: 'missing' | 'empty' | 'placeholder-mismatch';
  detail: string;
}

function placeholderNames(value: string): string {
  return [...value.matchAll(/\{\{\s*(\w+)[^}]*\}\}/g)]
    .map((match) => match[1])
    .sort()
    .join(',');
}

/**
 * Every locale must carry the union of all keys, with non-empty values
 * and the same `{{placeholder}}` names as the reference locale —
 * otherwise the UI silently falls back to English (UX §19).
 */
export function findI18nParityIssues(
  locales: Record<string, TranslationTree>,
  referenceLocale = 'en',
): I18nParityIssue[] {
  const flat = new Map(
    Object.entries(locales).map(([locale, tree]) => [locale, flattenTranslations(tree)]),
  );
  const allKeys = new Set([...flat.values()].flatMap((entries) => Object.keys(entries)));
  const reference = flat.get(referenceLocale) ?? {};
  const issues: I18nParityIssue[] = [];
  for (const [locale, entries] of flat) {
    for (const key of allKeys) {
      const value = entries[key];
      if (value === undefined) {
        issues.push({ locale, key, kind: 'missing', detail: `no ${locale} translation` });
        continue;
      }
      if (value.trim() === '') {
        issues.push({ locale, key, kind: 'empty', detail: 'blank translation' });
        continue;
      }
      const expected = reference[key];
      if (expected !== undefined && placeholderNames(value) !== placeholderNames(expected)) {
        issues.push({
          locale,
          key,
          kind: 'placeholder-mismatch',
          detail: `placeholders [${placeholderNames(value)}] != ${referenceLocale} [${placeholderNames(expected)}]`,
        });
      }
    }
  }
  return issues.sort((a, b) => a.locale.localeCompare(b.locale) || a.key.localeCompare(b.key));
}

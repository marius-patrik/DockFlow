import { describe, expect, test } from 'bun:test';
import cs from '../../src/i18n/cs';
import { resources } from '../../src/i18n/index';
import sk from '../../src/i18n/sk';
import { findI18nParityIssues } from '../../src/lib/i18n-parity/find-i18n-parity-issues';
import { flattenTranslations } from '../../src/lib/i18n-parity/flatten-translations';

describe('i18n parity', () => {
  test('flattenTranslations dots nested keys', () => {
    expect(flattenTranslations({ music: { queue: 'Queue' }, title: 'Dockflow' })).toEqual({
      'music.queue': 'Queue',
      title: 'Dockflow',
    });
  });

  test('detects missing, empty and placeholder-mismatch keys', () => {
    const issues = findI18nParityIssues({
      en: { a: 'Hello {{name}}', b: 'Bye', c: 'See {{count}}' },
      cs: { a: 'Ahoj', b: '  ' },
      sk: { a: 'Ahoj {{name}}', b: 'Ahoj', c: 'Pozri {{pocet}}', d: 'Len SK' },
    });
    expect(issues.map((issue) => `${issue.locale}:${issue.key}:${issue.kind}`)).toEqual([
      'cs:a:placeholder-mismatch',
      'cs:b:empty',
      'cs:c:missing',
      'cs:d:missing',
      'en:d:missing',
      'sk:c:placeholder-mismatch',
    ]);
  });

  test('shipped EN/CS/SK resources are in full parity (UX §19)', () => {
    const issues = findI18nParityIssues({
      en: resources.en.translation,
      cs,
      sk,
    });
    expect(issues).toEqual([]);
    const counts = [resources.en.translation, cs, sk].map(
      (translation) => Object.keys(flattenTranslations(translation)).length,
    );
    expect(new Set(counts).size).toBe(1);
    expect(counts[0]).toBeGreaterThan(700);
  });
});

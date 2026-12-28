import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { mergeRecoveredTranslations } from '../../src/lib/i18n-parity/merge-recovered-translations';

describe('mergeRecoveredTranslations', () => {
  test('main wins duplicates, recovered fills missing nested paths', () => {
    const main = { repository: { panel: 'Repository' }, title: 'Dockflow' };
    const merged = mergeRecoveredTranslations(main, [
      { repository: { panel: 'STALE', back: 'Back' }, extra: { key: 'Extra' } },
    ]);
    expect(merged).toEqual({
      repository: { panel: 'Repository', back: 'Back' },
      title: 'Dockflow',
      extra: { key: 'Extra' },
    });
  });

  test('i18n index stays slim: no locale data in the initial chunk', () => {
    const index = readFileSync(new URL('../../src/i18n/index.ts', import.meta.url), 'utf8');
    expect(index.length).toBeLessThan(10_000);
    expect(index).toContain("en: () => import('./en')");
    expect(index).not.toContain('export const resources');
  });
});

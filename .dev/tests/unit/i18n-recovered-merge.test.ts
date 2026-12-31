import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { mergeRecoveredTranslations } from '../../../packages/client/src/lib/i18n-parity/merge-recovered-translations';
import { tsStructure } from '../../scripts/ts-structure';

describe('mergeRecoveredTranslations', () => {
  test('fills only missing paths; main tree wins duplicates', () => {
    const main = { document: { title: 'Main' }, music: { queue: 'Queue' } };
    const merged = mergeRecoveredTranslations(main, [
      { document: { title: 'Recovered', designColour: { accent1: 'Accent 1' } } },
      { remoteServers: { title: 'Remote servers' } },
    ]);
    expect(merged).toEqual({
      document: { title: 'Main', designColour: { accent1: 'Accent 1' } },
      music: { queue: 'Queue' },
      remoteServers: { title: 'Remote servers' },
    });
  });

  test('later recovered parts fill what earlier parts lacked', () => {
    const merged = mergeRecoveredTranslations({}, [
      { slide: { title: 'Slide' } },
      { slide: { title: 'Other', draftAny: 'Draft: all' } },
    ]);
    expect(merged).toEqual({ slide: { title: 'Slide', draftAny: 'Draft: all' } });
  });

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
    const index = readFileSync(
      new URL('../../../packages/client/src/i18n/index.ts', import.meta.url),
      'utf8',
    );
    expect(index.length).toBeLessThan(10_000);
    const loaders = tsStructure(index).arrowProperties;
    expect(
      Object.keys(loaders)
        .filter((key) => loaders[key]?.includes('import'))
        .sort(),
    ).toEqual(['cs', 'en', 'sk']);
    expect(loaders.en).toContain('import');
    expect(tsStructure(index).callArgs).toContain("import('./en')");
  });
});

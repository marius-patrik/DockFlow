import { describe, expect, test } from 'bun:test';
import { mergeRecoveredTranslations } from '../../src/lib/i18n-parity/merge-recovered-translations';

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
});

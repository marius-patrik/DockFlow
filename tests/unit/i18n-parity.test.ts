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

  // Settings parity (track 8/8): the full-parity test above still passes
  // if a settings string is deleted from EN, CS and SK together, so pin
  // the settings-related subset explicitly. Verified 2026-12-28 against
  // dev: 335 settings/prefs/preference keys, 0 missing/empty/placeholder
  // issues in CS or SK.
  test('settings-related EN/CS/SK strings stay in parity', () => {
    const isSettingsKey = (key: string) => {
      const lower = key.toLowerCase();
      return lower.includes('settings') || lower.includes('prefs') || lower.includes('preference');
    };
    const flat = {
      en: flattenTranslations(resources.en.translation),
      cs: flattenTranslations(cs),
      sk: flattenTranslations(sk),
    };
    const settingsKeys = Object.keys(flat.en).filter(isSettingsKey).sort();
    expect(settingsKeys.length).toBeGreaterThanOrEqual(335);
    for (const coreKey of [
      'settings',
      'settingsProfileScope',
      'settingsNoProfileScope',
      'settingsNumberInvalid',
      'omnibar.settingsPlaceholder',
      'music.settings',
      'music.settingsHint',
      'help.openSettings',
      'help.context.settings.title',
      'repository.accountSettings',
      'repository.settingsPage.generalTitle',
      'repository.tab.settings',
      'keychain.otp.settings',
    ]) {
      expect(settingsKeys).toContain(coreKey);
    }
    const pickSettings = (entries: Record<string, string>) =>
      Object.fromEntries(Object.entries(entries).filter(([key]) => isSettingsKey(key)));
    for (const entries of [flat.cs, flat.sk]) {
      expect(Object.keys(pickSettings(entries)).sort()).toEqual(settingsKeys);
    }
    expect(
      findI18nParityIssues({
        en: pickSettings(flat.en),
        cs: pickSettings(flat.cs),
        sk: pickSettings(flat.sk),
      }),
    ).toEqual([]);
  });
});

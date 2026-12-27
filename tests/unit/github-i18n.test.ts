import { describe, expect, test } from 'bun:test';
import cs from '../../src/i18n/cs';
import { resources } from '../../src/i18n/index';
import sk from '../../src/i18n/sk';
import { flattenTranslations } from '../../src/lib/i18n-parity/flatten-translations';

const locales = {
  en: flattenTranslations(resources.en.translation),
  cs: flattenTranslations(cs),
  sk: flattenTranslations(sk),
};

describe('github i18n (Repository slice 27)', () => {
  test('github namespace exists with identical keys in EN/CS/SK', () => {
    const keys = Object.fromEntries(
      Object.entries(locales).map(([locale, flat]) => [
        locale,
        Object.keys(flat)
          .filter((key) => key.startsWith('repository.'))
          .sort(),
      ]),
    );
    expect(keys.en.length).toBeGreaterThan(90);
    expect(keys.cs).toEqual(keys.en);
    expect(keys.sk).toEqual(keys.en);
  });

  test('all 16 repository tab labels are localised', () => {
    const tabs = [
      'overview',
      'files',
      'branches',
      'commits',
      'tags',
      'issues',
      'pulls',
      'discussions',
      'wiki',
      'actions',
      'releases',
      'security',
      'projects',
      'insights',
      'packages',
      'settings',
    ];
    for (const tab of tabs) {
      for (const flat of Object.values(locales)) {
        expect(flat[`repository.tab.${tab}`]?.trim()).toBeTruthy();
      }
    }
    // Tab labels actually translate, not copy English everywhere.
    expect(locales.cs['repository.tab.overview']).not.toBe(locales.en['repository.tab.overview']);
    expect(locales.sk['repository.tab.files']).not.toBe(locales.en['repository.tab.files']);
  });

  test('interpolated strings keep the same placeholders per locale', () => {
    for (const key of [
      'repository.notificationsCount',
      'repository.repositoryCount',
      'repository.noRepositoriesMatch',
      'repository.clonedIntoWorkspace',
      'repository.pushed',
      'repository.commented',
    ]) {
      const placeholders = Object.values(locales).map((flat) =>
        [...(flat[key] ?? '').matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1]).sort(),
      );
      expect(placeholders[1]).toEqual(placeholders[0]);
      expect(placeholders[2]).toEqual(placeholders[0]);
      expect(placeholders[0].length).toBeGreaterThan(0);
    }
  });
});

import { describe, expect, test } from 'bun:test';
import { humaniseSettingKey } from '@/lib/settings-search/humanise-setting-key';
import { resolveSettingsFieldSection } from '@/lib/settings-search/resolve-settings-field-section';

const SECTIONS = [
  { id: 'general', fields: [{ key: 'general.language' }, { key: 'general.autosave' }] },
  { id: 'layout', fields: [{ key: 'general.hiddenStatusItems' }, { key: 'window.title' }] },
];

describe('settings deep link from a surface (TODO row 67)', () => {
  test('a key-only request resolves to its owning section', () => {
    expect(resolveSettingsFieldSection(SECTIONS, 'general.hiddenStatusItems')).toBe('layout');
    expect(resolveSettingsFieldSection(SECTIONS, 'window.title')).toBe('layout');
    expect(resolveSettingsFieldSection(SECTIONS, 'general.language')).toBe('general');
  });

  test('an unknown key resolves to the search fallback', () => {
    expect(resolveSettingsFieldSection(SECTIONS, 'general.nope')).toBeNull();
  });

  test('menu labels humanise the key leaf', () => {
    expect(humaniseSettingKey('general.hiddenStatusItems')).toBe('Hidden status items');
    expect(humaniseSettingKey('window.menuBarVisibility')).toBe('Menu bar visibility');
    expect(humaniseSettingKey('general.language')).toBe('Language');
  });
});

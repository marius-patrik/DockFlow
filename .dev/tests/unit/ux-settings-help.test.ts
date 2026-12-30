import { describe, expect, test } from 'bun:test';
import { settingsNavItems } from '@dockflow/plugin-preferences/components/SettingsPanel/settings-nav-items';
import { resolveSettingsNavGrouping } from '@dockflow/plugin-preferences/functions/settings-intent-group';

function navLabels(grouping: 'intent' | 'flat' | 'alphabetical') {
  return settingsNavItems({
    surface: 'preferences',
    grouping,
    tab: 'form',
    query: '',
    activeSectionId: 'general',
    isModified: () => false,
    isOwner: false,
    setSearch: () => undefined,
    setSectionId: () => undefined,
    setTab: () => undefined,
  })
    .filter((item) => item.id.startsWith('section-'))
    .map((item) => `${item.group}/${item.label}`);
}

describe('settings nav grouping setting (UX §15, everything configurable)', () => {
  test('grouping resolves junk to intent and honours explicit choices', () => {
    expect(resolveSettingsNavGrouping('flat')).toBe('flat');
    expect(resolveSettingsNavGrouping('alphabetical')).toBe('alphabetical');
    expect(resolveSettingsNavGrouping('intent')).toBe('intent');
    expect(resolveSettingsNavGrouping('junk')).toBe('intent');
    expect(resolveSettingsNavGrouping(undefined)).toBe('intent');
  });

  test('intent grouping renders contiguous intent headings', () => {
    const labels = navLabels('intent');
    expect(labels[0]).toBe('Everyday/General');
    const groups = labels.map((label) => label.split('/')[0]);
    expect(new Set(groups).size).toBe(groups.filter((g, i) => g !== groups[i - 1]).length);
    expect(groups).toContain('Privacy & data');
    expect(groups.filter((g) => g === 'More')).toEqual([]);
  });

  test('flat grouping keeps schema order under the surface heading', () => {
    const labels = navLabels('flat');
    expect(labels[0]).toBe('Preferences/General');
    expect(labels.every((label) => label.startsWith('Preferences/'))).toBe(true);
  });

  test('alphabetical grouping sorts section titles under the surface heading', () => {
    const titles = navLabels('alphabetical').map((label) => label.split('/')[1] ?? '');
    expect(titles).toEqual([...titles].sort((a, b) => a.localeCompare(b)));
    expect(titles[0]).toBe('Agent');
  });
});

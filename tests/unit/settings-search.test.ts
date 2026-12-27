import { describe, expect, test } from 'bun:test';
import { parseYaml } from '@/lib/parse-yaml';
import schemaJsonYaml from '../../settings.yaml';

const schemaJson: any = parseYaml(schemaJsonYaml);

import { normalizeSearchText } from '../../src/lib/palette/normalize-search-text';
import { matchesSectionQuery } from '../../src/lib/settings-search/matches-section-query';
import { matchesSettingQuery } from '../../src/lib/settings-search/matches-setting-query';
import { scoreSettingMatch } from '../../src/lib/settings-search/score-setting-match';

interface Field {
  key: string;
  label: string;
  description?: string;
  options?: { value: string; label: string }[];
}
interface Section {
  id: string;
  title: string;
  description?: string;
  fields: Field[];
}
const sections = (schemaJson as { sections: Section[] }).sections;
const all = sections.flatMap((section) => section.fields.map((field) => ({ section, field })));
const keysFor = (query: string) =>
  all
    .filter(({ section, field }) => matchesSettingQuery(field, section, query))
    .map(({ field }) => field.key);
const topKeyFor = (query: string) =>
  [...all]
    .map(({ section, field }) => ({
      key: field.key,
      score: scoreSettingMatch(field, section, query),
    }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)[0]?.key;

describe('settings search synonyms (UX phase 16)', () => {
  test('contract examples: dark, font size, dock', () => {
    expect(keysFor('dark')).toContain('appearance.theme');
    expect(keysFor('dark mode')).toContain('appearance.theme');
    expect(keysFor('font size')).toContain('appearance.fontSize');
    expect(keysFor('dock')).toContain('general.pinnedDockSize');
    expect(topKeyFor('dark')).toBe('appearance.theme');
  });

  test('concepts from other apps find their setting', () => {
    expect(keysFor('taskbar')).toContain('general.pinnedDockPosition');
    expect(keysFor('taskbar')).toContain('general.activityBarSide');
    expect(keysFor('text size')).toContain('appearance.fontSize');
    expect(keysFor('traffic lights')).toContain('appearance.windowControls');
    expect(keysFor('passwords')).toContain('browser.keychainAutofill');
    expect(keysFor('adblock')).toContain('browser.adBlock');
  });

  test('Czech/Slovak terms, diacritics optional', () => {
    expect(normalizeSearchText('Tmavý režim')).toBe('tmavy rezim');
    expect(keysFor('tmavý')).toContain('appearance.theme');
    expect(keysFor('tmavy rezim')).toContain('appearance.theme');
    expect(keysFor('veľkosť písma')).toContain('appearance.fontSize');
    expect(keysFor('velikost pisma')).toContain('appearance.fontSize');
  });

  test('multi-token queries narrow instead of failing', () => {
    const dock = keysFor('dock');
    const dockSize = keysFor('dock size');
    expect(dockSize.length).toBeGreaterThan(0);
    expect(dockSize.length).toBeLessThan(dock.length);
    expect(dockSize).toContain('general.pinnedDockSize');
    expect(keysFor('font terminal')).toContain('terminal.fontSize');
    expect(keysFor('font terminal')).not.toContain('appearance.fontSize');
  });

  test('option labels and keys still match', () => {
    const theme = all.find(({ field }) => field.key === 'appearance.theme');
    expect(theme).toBeDefined();
    if (theme) {
      expect(matchesSettingQuery(theme.field, theme.section, 'appearance.theme')).toBe(true);
      expect(matchesSettingQuery(theme.field, theme.section, 'appearance theme')).toBe(true);
    }
  });

  test('ranking: label beats synonym beats description', () => {
    expect(topKeyFor('theme')).toBe('appearance.theme');
    expect(topKeyFor('zoom')).toBe('appearance.uiScale');
    const field = { key: 'x.y', label: 'Alpha', description: 'mentions beta' };
    expect(scoreSettingMatch(field, undefined, 'alpha')).toBeGreaterThan(
      scoreSettingMatch(field, undefined, 'beta'),
    );
    expect(scoreSettingMatch(field, undefined, 'gamma')).toBe(0);
  });

  test('empty query matches everything, nonsense matches nothing', () => {
    expect(keysFor('').length).toBe(all.length);
    expect(keysFor('   ').length).toBe(all.length);
    expect(keysFor('zzqqx')).toEqual([]);
  });

  test('section synonyms', () => {
    const appearance = sections.find((section) => section.id === 'appearance');
    const keychain = sections.find((section) => section.id === 'keychain');
    expect(appearance && matchesSectionQuery(appearance, 'dark')).toBe(true);
    expect(keychain && matchesSectionQuery(keychain, 'passwords')).toBe(true);
    expect(appearance && matchesSectionQuery(appearance, 'database')).toBe(false);
  });
});

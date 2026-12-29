import { describe, expect, test } from 'bun:test';
import { parseYaml } from '@/lib/parse-yaml';
import schemaJsonYaml from '../../../settings.yaml';

const schemaJson: any = parseYaml(schemaJsonYaml);

import { normalizeSearchText } from '../../../packages/client/src/lib/palette/normalize-search-text';
import { matchesSectionQuery } from '../../../packages/client/src/lib/settings-search/matches-section-query';
import { matchesSettingQuery } from '../../../packages/client/src/lib/settings-search/matches-setting-query';
import { scoreSettingMatch } from '../../../packages/client/src/lib/settings-search/score-setting-match';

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
    expect(
      keysFor('font terminal').filter(
        (k) => k === 'appearance.fontSize' || k === 'terminal.fontSize',
      ),
    ).toEqual(['terminal.fontSize']);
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

describe('settings search tokenisation and section identity', () => {
  test('punctuation and camelCase tokenise like spaced words', () => {
    expect(keysFor('dark-mode')).toContain('appearance.theme');
    expect(keysFor('darkMode')).toContain('appearance.theme');
    expect(keysFor('font-size,')).toContain('appearance.fontSize');
    expect(keysFor('editor.fontSize')).toContain('editor.fontSize');
    expect(keysFor('---')).toEqual([]);
  });

  test('question filler does not block narrowing (EN/CS/SK)', () => {
    expect(keysFor('how to dark mode')).toContain('appearance.theme');
    expect(keysFor('jak na tmavý režim')).toContain('appearance.theme');
    expect(keysFor('ako na veľkosť písma')).toContain('appearance.fontSize');
  });

  test('section match is identity, not incidental description words', () => {
    const workspace = sections.find((section) => section.id === 'workspace');
    const agent = sections.find((section) => section.id === 'agent');
    // "git"/"gateway" appear in section descriptions; matching the whole
    // section would surface every field instead of narrowing.
    expect(workspace && matchesSectionQuery(workspace, 'git')).toBe(false);
    expect(agent && matchesSectionQuery(agent, 'gateway')).toBe(false);
    // The concepts still find their fields.
    expect(keysFor('git')).toContain('git.autofetch');
    expect(keysFor('gateway')).toContain('agent.defaultModel');
  });

  test('workspace/music/video sections have identity synonyms (CS/SK)', () => {
    const music = sections.find((section) => section.id === 'music');
    const video = sections.find((section) => section.id === 'video');
    const workspace = sections.find((section) => section.id === 'workspace');
    expect(music && matchesSectionQuery(music, 'hudba')).toBe(true);
    expect(video && matchesSectionQuery(video, 'film')).toBe(true);
    expect(workspace && matchesSectionQuery(workspace, 'pracovný priestor')).toBe(true);
    expect(keysFor('hudba kvalita')).toContain('music.streamQuality');
  });

  test('notifications, music and video concepts (EN/CS/SK)', () => {
    expect(keysFor('dnd')).toContain('general.notificationsDoNotDisturb');
    expect(keysFor('nerušiť')).toContain('general.notificationsDoNotDisturb');
    expect(keysFor('tiché hodiny')).toContain('general.quietHours');
    expect(keysFor('titulky')).toContain('video.subtitleAutoLoad');
    expect(keysFor('texty písní')).toContain('music.lyricsSources');
    expect(keysFor('offline')).toContain('music.storageLimitMb');
    expect(keysFor('screenshot')).toContain('video.snapshotFormat');
    expect(keysFor('gitignore')).toContain('search.useIgnoreFiles');
    expect(keysFor('utf8')).toContain('files.encoding');
  });

  test('letters NFD cannot decompose still fold', () => {
    const field = { key: 'x.y', label: 'Straße Æther' };
    expect(matchesSettingQuery(field, undefined, 'strasse')).toBe(true);
    expect(matchesSettingQuery(field, undefined, 'aether')).toBe(true);
    expect(scoreSettingMatch(field, undefined, 'strasse')).toBeGreaterThan(0);
  });

  test('titlebar/status bar/sidebar visibility is findable', () => {
    expect(keysFor('titlebar')).toContain('appearance.titlebarVisible');
    expect(topKeyFor('titlebar')).toBe('appearance.titlebarVisible');
    expect(keysFor('show titlebar')).toContain('appearance.titlebarVisible');
    expect(keysFor('enable title bar')).toContain('appearance.titlebarVisible');
    expect(keysFor('status bar')).toContain('appearance.statusbarVisible');
    expect(keysFor('sidebar')).toContain('appearance.sidebarVisible');
  });

  test('one typo still finds the setting, exact matches rank above', () => {
    // Insertion, substitution and adjacent transposition, 5+ letters.
    expect(keysFor('themme')).toContain('appearance.theme');
    expect(keysFor('appearence')).toContain('appearance.theme');
    expect(keysFor('notifcations')).toContain('general.notifySuccess');
    expect(keysFor('keychian')).toContain('browser.keychainAutofill');
    // Multi-token: the typo token narrows with the exact one.
    expect(keysFor('themme dark')).toContain('appearance.theme');
    // Section identity tolerates the same typo.
    const appearance = sections.find((section) => section.id === 'appearance');
    expect(appearance && matchesSectionQuery(appearance, 'appearence')).toBe(true);
    // Ranking: an exact label match outranks a typo-only match.
    const theme = all.find(({ field }) => field.key === 'appearance.theme');
    expect(theme).toBeDefined();
    if (theme) {
      const exact = scoreSettingMatch(theme.field, theme.section, 'theme');
      const typo = scoreSettingMatch(theme.field, theme.section, 'themme');
      expect(typo).toBeGreaterThan(0);
      expect(exact).toBeGreaterThan(typo);
    }
  });
});

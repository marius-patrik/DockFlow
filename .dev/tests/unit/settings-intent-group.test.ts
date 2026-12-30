import { describe, expect, test } from 'bun:test';
import { sectionBelongsToSurface } from '@/lib/section-belongs-to-surface';
import { settingsIntentGroup } from '@/lib/settings-intent-group';
import { settingsIntentRank } from '@/lib/settings-intent-rank';
import { SETTINGS_SCHEMA } from '@/lib/settings-schema';

describe('settings IA grouped by user intent (UX §15)', () => {
  test('every schema section has an intent group and groups stay contiguous in nav order', () => {
    for (const surface of ['preferences', 'appearance'] as const) {
      const sections = SETTINGS_SCHEMA.sections
        .filter((section) => sectionBelongsToSurface(section.id, surface))
        .sort((a, b) => settingsIntentRank(a.id) - settingsIntentRank(b.id));
      const groups = sections.map((section) => settingsIntentGroup(section.id));
      expect(groups.filter((g) => g === 'More')).toEqual([]);
      // Each group appears in one contiguous run, so its header renders once.
      expect(new Set(groups).size).toBe(groups.filter((g, i) => g !== groups[i - 1]).length);
    }
  });

  test('intent groups name what the user came to do', () => {
    expect(settingsIntentGroup('general')).toBe('Everyday');
    expect(settingsIntentGroup('layout')).toBe('Look & layout');
    expect(settingsIntentGroup('appearance')).toBe('Look & layout');
    expect(settingsIntentGroup('editor')).toBe('Editing & files');
    expect(settingsIntentGroup('document')).toBe('Editing & files');
    expect(settingsIntentGroup('terminal')).toBe('Tools');
    expect(settingsIntentGroup('music')).toBe('Media');
    expect(settingsIntentGroup('keychain')).toBe('Privacy & data');
    expect(settingsIntentGroup('labs')).toBe('Experimental');
  });

  test('fields live in the section matching their intent, on the owning surface', () => {
    const sectionOf = (key: string) =>
      SETTINGS_SCHEMA.sections.find((section) => section.fields.some((field) => field.key === key))
        ?.id;
    // Preferred colour themes are appearance, not layout.
    expect(sectionOf('workbench.preferredDarkColorTheme')).toBe('appearance');
    expect(sectionOf('workbench.preferredLightColorTheme')).toBe('appearance');
    // App behaviour belongs in Preferences (General), never Appearance.
    for (const key of [
      'telemetry.telemetryLevel',
      'update.channel',
      'extensions.autoUpdate',
      'extensions.ignoreRecommendations',
      'workbench.welcomePage.walkthroughs.openOnInstall',
      'workbench.personalisedStart.enabled',
    ]) {
      expect(sectionOf(key)).toBe('general');
    }
    expect(sectionOf('git.openRepositoryInParentFolders')).toBe('workspace');
    expect(sectionOf('security.workspace.trust.enabled')).toBe('workspace');
    expect(sectionOf('remote.autoForwardPorts')).toBe('workspace');
    expect(sectionOf('debug.toolBarLocation')).toBe('editor');
    expect(sectionOf('debug.openDebug')).toBe('editor');
    expect(sectionOf('chat.commandCenterEnabled')).toBe('agent');
    // The Appearance surface holds only look/layout fields after the audit.
    const appearanceKeys = SETTINGS_SCHEMA.sections
      .filter((section) => sectionBelongsToSurface(section.id, 'appearance'))
      .flatMap((section) => section.fields.map((field) => field.key));
    expect(appearanceKeys.filter((k) => k.startsWith('telemetry.'))).toEqual([]);
    expect(appearanceKeys).toContain('workbench.preferredDarkColorTheme');
  });
});

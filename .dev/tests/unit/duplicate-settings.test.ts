import { describe, expect, test } from 'bun:test';
import { migrateSettingKeys } from '@/lib/migrate-setting-keys';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { SETTINGS_SCHEMA } from '@/lib/settings-schema';

const REMOVED = [
  'window.autoDetectColorScheme',
  'workbench.editorShowTabs',
  'workbench.panelAlignment',
  'workbench.editorActionsLocation',
  'workbench.walkthroughsOpenOnInstall',
  'workbench.productIconTheme',
  'workbench.statusBarVisible',
];

describe('duplicate settings removed (2026-12-28)', () => {
  test('schema has one field per key and per label in Layout/Appearance', () => {
    const fields = SETTINGS_SCHEMA.sections.flatMap((section) => section.fields);
    const keys = fields.map((field) => field.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.filter((key) => (REMOVED as readonly string[]).includes(key))).toEqual([]);
    expect(
      Object.keys(SETTING_DEFAULTS).filter((key) => (REMOVED as readonly string[]).includes(key)),
    ).toEqual([]);
    const scoped = SETTINGS_SCHEMA.sections
      .filter((section) => section.id === 'layout' || section.id === 'appearance')
      .flatMap((section) => section.fields.map((field) => field.label));
    expect(new Set(scoped).size).toBe(scoped.length);
    expect(keys).toContain('appearance.theme');
  });

  test('stored auto-detect migrates to Theme System and drops the key', () => {
    expect(
      migrateSettingKeys({ 'window.autoDetectColorScheme': true, 'appearance.theme': 'dark' }),
    ).toEqual({ 'appearance.theme': 'system' });
    expect(
      migrateSettingKeys({ 'window.autoDetectColorScheme': false, 'appearance.theme': 'light' }),
    ).toEqual({ 'appearance.theme': 'light' });
  });

  test('stored duplicates migrate to their canonical key, canonical wins', () => {
    expect(
      migrateSettingKeys({
        'workbench.editorShowTabs': 'single',
        'workbench.panelAlignment': 'left',
        'workbench.editorActionsLocation': 'hidden',
        'workbench.walkthroughsOpenOnInstall': false,
        'workbench.statusBarVisible': false,
        'workbench.productIconTheme': 'static',
      }),
    ).toEqual({
      'workbench.editor.showTabs': 'single',
      'workbench.panel.alignment': 'left',
      'workbench.editor.editorActionsLocation': 'hidden',
      'workbench.welcomePage.walkthroughs.openOnInstall': false,
      'appearance.statusbarVisible': false,
      'appearance.uiIconPack': 'static',
    });
    expect(
      migrateSettingKeys({
        'workbench.editorShowTabs': 'single',
        'workbench.editor.showTabs': 'none',
        'workbench.productIconTheme': 'default',
        'appearance.uiIconPack': 'animated',
      }),
    ).toEqual({ 'workbench.editor.showTabs': 'none', 'appearance.uiIconPack': 'animated' });
  });
});

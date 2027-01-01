import { describe, expect, test } from 'bun:test';
import { resolveSettingsNavWidth } from '@/lib/settings-intent-group';
import { SETTINGS_SCHEMA } from '@/lib/settings-schema';
import { migratePinnedPanels } from '../../../packages/lib/src/migrate-pinned-panels';
import { PANEL_IDS } from '../../../packages/lib/src/panel-ids';
import {
  APPEARANCE_SECTION_IDS,
  initialSettingsView,
  isLegacySettingsPanelId,
  isSettingsViewId,
  legacySettingsPanelTarget,
  SETTINGS_APP_PANEL_ID,
  SETTINGS_APP_VIEWS,
} from '../../../packages/lib/src/settings-app';

/**
 * One Settings app (issue #1859): Appearance and the Layout editor are
 * sections/views inside the single `settings` panel, enumerated once
 * in the canonical definition every surface derives from.
 */
describe('one Settings app', () => {
  test('settings is the only registered settings panel', () => {
    expect(PANEL_IDS).toContain(SETTINGS_APP_PANEL_ID);
    const panelIds: readonly string[] = PANEL_IDS;
    expect(
      panelIds.filter((id) => id === 'settings' || id === 'appearance' || id === 'layout'),
    ).toEqual(['settings']);
  });

  test('canonical views are unique and cover appearance + layout editor', () => {
    const ids = SETTINGS_APP_VIEWS.map((view) => view.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ['form', 'profiles', 'theme', 'pinned', 'layout-editor', 'window-rules']) {
      expect(ids).toContain(id);
    }
    for (const view of SETTINGS_APP_VIEWS) {
      expect(view.label.trim()).toBe(view.label);
      expect(view.label.length).toBeGreaterThan(0);
    }
  });

  test('appearance sections exist in the schema, inside the one app', () => {
    const sectionIds = SETTINGS_SCHEMA.sections.map((section) => section.id);
    for (const id of APPEARANCE_SECTION_IDS) expect(sectionIds).toContain(id);
    // No partition: every schema section is reachable in the one app,
    // and section ids are unique so nothing renders twice.
    expect(new Set(sectionIds).size).toBe(sectionIds.length);
  });

  test('deep-link views validate against the canonical definition', () => {
    expect(initialSettingsView('layout-editor')).toBe('layout-editor');
    expect(initialSettingsView('profiles')).toBe('profiles');
    expect(initialSettingsView('section:appearance')).toBe('form');
    expect(initialSettingsView('nope')).toBe('form');
    expect(initialSettingsView(null)).toBe('form');
    expect(isSettingsViewId('theme')).toBe(true);
    expect(isSettingsViewId('appearance')).toBe(false);
  });

  test('legacy Appearance/Layout panels restore into the one app', () => {
    expect(legacySettingsPanelTarget('appearance')).toEqual({
      panelId: 'settings',
      view: 'form',
      sectionId: 'appearance',
    });
    expect(legacySettingsPanelTarget('layout')).toEqual({
      panelId: 'settings',
      view: 'layout-editor',
    });
    expect(isLegacySettingsPanelId('appearance')).toBe(true);
    expect(isLegacySettingsPanelId('layout')).toBe(true);
    expect(legacySettingsPanelTarget('settings')).toBeUndefined();
    expect(legacySettingsPanelTarget('files')).toBeUndefined();
  });

  test('pinned appearance/layout migrate to the one Settings app', () => {
    expect(migratePinnedPanels(['files', 'appearance', 'layout', 'settings'])).toEqual([
      'files',
      'settings',
    ]);
    expect(migratePinnedPanels(['appearance'])).toEqual(['settings']);
  });

  test('nav width is adjustable and clamped to the schema range', () => {
    expect(resolveSettingsNavWidth(undefined)).toBe(176);
    expect(resolveSettingsNavWidth(220)).toBe(220);
    expect(resolveSettingsNavWidth(10)).toBe(140);
    expect(resolveSettingsNavWidth(9999)).toBe(320);
    expect(resolveSettingsNavWidth('wide')).toBe(176);
    const field = SETTINGS_SCHEMA.sections
      .flatMap((section) => section.fields)
      .find((candidate) => candidate.key === 'general.settingsNavWidth');
    expect(field?.default).toBe(176);
  });
});

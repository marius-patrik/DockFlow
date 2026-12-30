import { describe, expect, test } from 'bun:test';
import { parseYaml } from '@/lib/parse-yaml';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { THEME_MANAGED_KEYS } from '@/lib/theme-stack';
import { hotExitPromptsOnLeave } from '@/lib/workbench-options/hot-exit-prompts-on-leave';
import { preferredThemeMode } from '@/lib/workbench-options/preferred-theme-mode';
import { resolveEditorActionsLocation } from '@/lib/workbench-options/resolve-editor-actions-location';
import { resolveHotExit } from '@/lib/workbench-options/resolve-hot-exit';
import { resolvePanelAlignment } from '@/lib/workbench-options/resolve-panel-alignment';
import { resolvePreferredThemeName } from '@/lib/workbench-options/resolve-preferred-theme-name';
import { resolveTerminalTabsEnabled } from '@/lib/workbench-options/resolve-terminal-tabs-enabled';
import { WORKSPACE_SETTING_KEYS } from '@/lib/workbench-options/workspace-setting-keys';
import schemaYaml from '../../../settings.yaml';

const schema = parseYaml<{
  sections: { fields: { key: string; default: unknown }[] }[];
}>(schemaYaml);

const KEYS = [
  'workbench.panel.alignment',
  'workbench.editor.editorActionsLocation',
  'workbench.preferredDarkColorTheme',
  'workbench.preferredLightColorTheme',
  'files.hotExit',
  'terminal.integrated.tabs.enabled',
] as const;

describe('settings batch 3 resolvers', () => {
  test('panel alignment / editor actions / hot exit junk defaults', () => {
    expect(resolvePanelAlignment('center')).toBe('center');
    expect(resolvePanelAlignment('junk')).toBe('justify');
    expect(resolveEditorActionsLocation('hidden')).toBe('hidden');
    expect(resolveEditorActionsLocation(42)).toBe('default');
    expect(resolveHotExit('off')).toBe('off');
    expect(resolveHotExit(undefined)).toBe('onExit');
  });
  test('hot exit prompts only when off with dirty editors', () => {
    expect(hotExitPromptsOnLeave('off', 2)).toBe(true);
    expect(hotExitPromptsOnLeave('off', 0)).toBe(false);
    expect(hotExitPromptsOnLeave('onExit', 2)).toBe(false);
  });
  test('preferred theme names and mode inference', () => {
    expect(resolvePreferredThemeName('  Solarized Dark ', 'dark')).toBe('Solarized Dark');
    expect(resolvePreferredThemeName('', 'light')).toBe('Default Light Modern');
    expect(resolvePreferredThemeName(42, 'dark')).toBe('Default Dark Modern');
    expect(preferredThemeMode('Default Light Modern', 'dark')).toBe('light');
    expect(preferredThemeMode('Monokai', 'dark')).toBe('dark');
    expect(preferredThemeMode('Monokai', 'light')).toBe('light');
  });
  test('terminal tabs', () => {
    expect(resolveTerminalTabsEnabled(false)).toBe(false);
    expect(resolveTerminalTabsEnabled(undefined)).toBe(true);
    expect(resolveTerminalTabsEnabled('junk')).toBe(true);
  });
  test('schema/defaults/theme-managed contract', () => {
    const fields = new Map<string, { default: unknown }>();
    for (const section of schema.sections)
      for (const field of section.fields) fields.set(field.key, field);
    for (const key of KEYS) {
      expect(fields.has(key)).toBe(true);
      expect(fields.get(key)?.default).toEqual(SETTING_DEFAULTS[key]);
    }
    // Preferred themes name the profile to activate (panel-preferred
    // contract): account-level meta keys, never layer-set, so they are
    // neither workspace-listed nor theme-managed. The other four are.
    for (const key of KEYS) {
      if (key.startsWith('workbench.preferred')) {
        expect(WORKSPACE_SETTING_KEYS.filter((k) => k === key)).toEqual([]);
        expect(THEME_MANAGED_KEYS.filter((k) => k === key)).toEqual([]);
        expect(SETTING_DEFAULTS[key]).toBe('');
      } else {
        expect(WORKSPACE_SETTING_KEYS).toContain(key);
        expect(THEME_MANAGED_KEYS).toContain(key);
      }
    }
  });
});

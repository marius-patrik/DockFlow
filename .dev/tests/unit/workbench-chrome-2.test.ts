import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolveEditorActionsLocation } from '@dockflow/lib/workbench-options/resolve-settings-batch3';
import { resolveShowTabs as resolveEditorShowTabs } from '@dockflow/lib/workbench-options/resolve-show-tabs';
import { resolveTitleBarStyle } from '@dockflow/plugin-preferences/functions/resolve-title-bar-style';
import { WORKSPACE_SETTING_KEYS } from '@dockflow/plugin-preferences/functions/workspace-setting-keys';
import { parseYaml } from '@/lib/parse-yaml';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { THEME_MANAGED_KEYS } from '@/lib/theme-stack';
import type { SettingField } from '../../../packages/client/src/lib/settings';
import { SETTINGS_SCHEMA } from '../../../packages/client/src/lib/settings-schema';
import schemaJsonYaml from '../../../settings.yaml';
import { parseCss } from '../../scripts/css-rules';

const schemaJson = parseYaml<{ sections: { id: string }[] }>(schemaJsonYaml);

const KEYS = [
  'window.titleBarStyle',
  'workbench.editor.showTabs',
  'workbench.editor.editorActionsLocation',
  'workbench.welcomePage.walkthroughs.openOnInstall',
] as const;

describe('workbench chrome 2 resolvers', () => {
  test('title bar style: native only when exact, junk is custom', () => {
    expect(resolveTitleBarStyle('native')).toBe('native');
    expect(resolveTitleBarStyle('custom')).toBe('custom');
    expect(resolveTitleBarStyle(undefined)).toBe('custom');
    expect(resolveTitleBarStyle('hidden')).toBe('custom');
  });

  test('editor show tabs: known modes pass, junk is multiple', () => {
    expect(resolveEditorShowTabs('single')).toBe('single');
    expect(resolveEditorShowTabs('none')).toBe('none');
    expect(resolveEditorShowTabs('multiple')).toBe('multiple');
    expect(resolveEditorShowTabs(null)).toBe('multiple');
    expect(resolveEditorShowTabs(true)).toBe('multiple');
  });

  test('editor actions location: known modes pass, junk is default', () => {
    expect(resolveEditorActionsLocation('titleBar')).toBe('titleBar');
    expect(resolveEditorActionsLocation('hidden')).toBe('hidden');
    expect(resolveEditorActionsLocation('default')).toBe('default');
    expect(resolveEditorActionsLocation(0)).toBe('default');
  });
});

describe('workbench chrome 2 settings contract', () => {
  test('schema fields, stock defaults, theme-managed, workspace keys', () => {
    expect(schemaJson.sections.map((section) => section.id)).toEqual(
      SETTINGS_SCHEMA.sections.map((section) => section.id),
    );
    const fields = new Map(
      SETTINGS_SCHEMA.sections.flatMap((section) =>
        section.fields.map((f): [string, SettingField] => [f.key, f]),
      ),
    );
    const defaults: Record<string, string | boolean> = {
      'window.titleBarStyle': 'custom',
      'workbench.editor.showTabs': 'multiple',
      'workbench.editor.editorActionsLocation': 'default',
      'workbench.welcomePage.walkthroughs.openOnInstall': true,
    };
    for (const key of KEYS) {
      expect(fields.get(key)?.default).toBe(defaults[key]);
      expect(SETTING_DEFAULTS[key]).toBe(defaults[key]);
      expect(THEME_MANAGED_KEYS).toContain(key);
      expect(WORKSPACE_SETTING_KEYS).toContain(key);
    }
    expect(fields.get('workbench.editor.showTabs')?.options?.map((o) => o.value)).toEqual([
      'multiple',
      'single',
      'none',
    ]);
    expect(
      fields.get('workbench.editor.editorActionsLocation')?.options?.map((o) => o.value),
    ).toEqual(['default', 'titleBar', 'hidden']);
  });

  test('show-tabs modes hide tabs through parsed shell CSS', () => {
    const sheet = parseCss(
      readFileSync(new URL('../../../packages/client/src/index.css', import.meta.url), 'utf8'),
    );
    const showTabs = [...sheet.selectors].filter((selector) => selector.includes('data-show-tabs'));
    expect(showTabs.sort()).toEqual([
      'html[data-show-tabs="none"] .dv-tabs-and-actions-container',
      'html[data-show-tabs="single"] .dv-tabs-container .dv-tab.dv-inactive-tab',
      'html[data-show-tabs="single"] .dv-tabs-container .dv-tab:not(.dv-active-tab):not(:has([data-pinned-tab]))',
    ]);
    expect(
      sheet.declaration('html[data-show-tabs="none"] .dv-tabs-and-actions-container', 'display'),
    ).toBe('none');
  });
});

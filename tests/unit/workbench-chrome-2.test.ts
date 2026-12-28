import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@/lib/parse-yaml';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { THEME_MANAGED_KEYS } from '@/lib/theme-stack';
import { resolveEditorActionsLocation } from '@/lib/workbench-options/resolve-editor-actions-location';
import { resolveEditorShowTabs } from '@/lib/workbench-options/resolve-editor-show-tabs';
import { resolveProductIconTheme } from '@/lib/workbench-options/resolve-product-icon-theme';
import { resolveTitleBarStyle } from '@/lib/workbench-options/resolve-title-bar-style';
import { WORKSPACE_SETTING_KEYS } from '@/lib/workbench-options/workspace-setting-keys';
import schemaJsonYaml from '../../settings.yaml';

const schemaJson: any = parseYaml(schemaJsonYaml);

const KEYS = [
  'window.titleBarStyle',
  'workbench.editorShowTabs',
  'workbench.editorActionsLocation',
  'workbench.productIconTheme',
  'workbench.walkthroughsOpenOnInstall',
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

  test('product icon theme overrides the UI pack, default follows it', () => {
    expect(resolveProductIconTheme('static', 'animated')).toBe('static');
    expect(resolveProductIconTheme('animated', 'static')).toBe('animated');
    expect(resolveProductIconTheme('default', 'static')).toBe('static');
    expect(resolveProductIconTheme('default', 'animated')).toBe('animated');
    expect(resolveProductIconTheme('junk', 'junk')).toBe('animated');
    expect(resolveProductIconTheme(undefined, undefined)).toBe('animated');
  });
});

describe('workbench chrome 2 settings contract', () => {
  test('schema fields, stock defaults, theme-managed, workspace keys', () => {
    type SchemaField = {
      key: string;
      default?: unknown;
      options?: { label: string; value: string }[];
    };
    const fields = new Map<string, SchemaField>(
      schemaJson.sections.flatMap((section) =>
        section.fields.map((f) => [f.key, f as SchemaField] as const),
      ),
    );
    const defaults: Record<string, string | boolean> = {
      'window.titleBarStyle': 'custom',
      'workbench.editorShowTabs': 'multiple',
      'workbench.editorActionsLocation': 'default',
      'workbench.productIconTheme': 'default',
      'workbench.walkthroughsOpenOnInstall': true,
    };
    for (const key of KEYS) {
      expect(fields.get(key)?.default).toBe(defaults[key]);
      expect(SETTING_DEFAULTS[key]).toBe(defaults[key]);
      expect(THEME_MANAGED_KEYS).toContain(key);
      expect(WORKSPACE_SETTING_KEYS).toContain(key);
    }
    expect(fields.get('workbench.editorShowTabs')?.options?.map((o) => o.value)).toEqual([
      'multiple',
      'single',
      'none',
    ]);
    expect(fields.get('workbench.editorActionsLocation')?.options?.map((o) => o.value)).toEqual([
      'default',
      'titleBar',
      'hidden',
    ]);
  });

  test('consumers read the settings, no profile branches', () => {
    const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
    expect(read('src/components/TitleBar.tsx')).toContain('window.titleBarStyle');
    expect(read('src/lib/settings.ts')).toContain('workbench.editorShowTabs');
    expect(read('src/index.css')).toContain('data-show-tabs="single"');
    expect(read('src/index.css')).toContain('data-show-tabs="none"');
    expect(read('src/components/GlobalToolbar.tsx')).toContain('workbench.editorActionsLocation');
    expect(read('src/lib/icon-theme.ts')).toContain('workbench.productIconTheme');
    expect(read('src/components/EmptyWorkspace.tsx')).toContain(
      'workbench.walkthroughsOpenOnInstall',
    );
    for (const path of [
      'src/components/TitleBar.tsx',
      'src/components/GlobalToolbar.tsx',
      'src/components/EmptyWorkspace.tsx',
      'src/lib/icon-theme.ts',
    ]) {
      expect(read(path)).not.toMatch(/profile\s*===|profileId\s*===/);
    }
  });
});
import type { SettingField } from '../../src/lib/settings';
import { SETTINGS_SCHEMA } from '../../src/lib/settings-schema';
    const fields = new Map(
      SETTINGS_SCHEMA.sections.flatMap((section) =>
        section.fields.map((f): [string, SettingField] => [f.key, f]),
    const defaults: Record<string, unknown> = {

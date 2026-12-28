import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@/lib/parse-yaml';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { parseProfileState, stackPatch, THEME_MANAGED_KEYS } from '@/lib/theme-stack';
import { preferredProfileForScheme } from '@/lib/workbench-options/preferred-profile-for-scheme';
import { resolvePanelAlignment } from '@/lib/workbench-options/resolve-panel-alignment';
import { WORKSPACE_SETTING_KEYS } from '@/lib/workbench-options/workspace-setting-keys';
import schemaJsonYaml from '../../settings.yaml';

const schemaJson: any = parseYaml(schemaJsonYaml);

const KEYS = [
  'workbench.panelAlignment',
  'workbench.preferredDarkColorTheme',
  'workbench.preferredLightColorTheme',
] as const;

describe('panel alignment + preferred theme resolvers', () => {
  test('panel alignment: known modes pass, junk is justify', () => {
    expect(resolvePanelAlignment('center')).toBe('center');
    expect(resolvePanelAlignment('left')).toBe('left');
    expect(resolvePanelAlignment('right')).toBe('right');
    expect(resolvePanelAlignment('justify')).toBe('justify');
    expect(resolvePanelAlignment(undefined)).toBe('justify');
    expect(resolvePanelAlignment('middle')).toBe('justify');
  });

  test('preferred profile: scheme picks its theme only while auto-detect is on', () => {
    const base = {
      autoDetectColorScheme: true,
      preferredDarkColorTheme: 'vscode',
      preferredLightColorTheme: 'dockflow',
      activeProfileId: 'macos',
    };
    expect(preferredProfileForScheme({ ...base, scheme: 'dark' })).toBe('vscode');
    expect(preferredProfileForScheme({ ...base, scheme: 'light' })).toBe('dockflow');
    expect(
      preferredProfileForScheme({ ...base, scheme: 'dark', autoDetectColorScheme: false }),
    ).toBeNull();
    expect(
      preferredProfileForScheme({ ...base, scheme: 'dark', activeProfileId: 'vscode' }),
    ).toBeNull();
    expect(
      preferredProfileForScheme({ ...base, scheme: 'dark', preferredDarkColorTheme: '  ' }),
    ).toBeNull();
    expect(
      preferredProfileForScheme({ ...base, scheme: 'light', preferredLightColorTheme: 42 }),
    ).toBeNull();
    expect(
      preferredProfileForScheme({ ...base, scheme: 'dark', preferredDarkColorTheme: ' vscode ' }),
    ).toBe('vscode');
  });

  test('meta keys survive a profile switch instead of resetting', () => {
    const state = parseProfileState(null);
    const patch = stackPatch(
      {
        'window.autoDetectColorScheme': true,
        'workbench.preferredDarkColorTheme': 'vscode',
        'workbench.preferredLightColorTheme': 'dockflow',
        'appearance.theme': 'light',
      },
      state,
      [],
      'vscode',
    );
    expect(patch['window.autoDetectColorScheme']).toBe(true);
    expect(patch['workbench.preferredDarkColorTheme']).toBe('vscode');
    expect(patch['workbench.preferredLightColorTheme']).toBe('dockflow');
    // Ordinary schema keys still reset to defaults on switch.
    expect(patch['appearance.theme']).toBe(SETTING_DEFAULTS['appearance.theme']);
  });
});

describe('panel alignment + preferred themes settings contract', () => {
  test('schema fields and stock defaults; alignment theme-managed, preferred account-level', () => {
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
    const defaults: Record<string, string> = {
      'workbench.panelAlignment': 'justify',
      'workbench.preferredDarkColorTheme': '',
      'workbench.preferredLightColorTheme': '',
    };
    for (const key of KEYS) {
      expect(fields.get(key)?.default).toBe(defaults[key]);
      expect(SETTING_DEFAULTS[key]).toBe(defaults[key]);
    }
    expect(fields.get('workbench.panelAlignment')?.options?.map((o) => o.value)).toEqual([
      'justify',
      'center',
      'left',
      'right',
    ]);
    expect(THEME_MANAGED_KEYS).toContain('workbench.panelAlignment');
    expect(WORKSPACE_SETTING_KEYS).toContain('workbench.panelAlignment');
    // Preferred themes describe which profile to be in: account
    // preferences outside profile buckets, never layer-set.
    expect(THEME_MANAGED_KEYS).not.toContain('workbench.preferredDarkColorTheme');
    expect(THEME_MANAGED_KEYS).not.toContain('workbench.preferredLightColorTheme');
  });

  test('consumers read the settings, no profile branches', () => {
    const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
    expect(read('src/lib/settings.ts')).toContain('workbench.panelAlignment');
    expect(read('src/App.tsx')).toContain('workbench.preferredDarkColorTheme');
    expect(read('src/App.tsx')).toContain('workbench.preferredLightColorTheme');
    expect(read('src/components/GroupHeaderActions.tsx')).toContain('dockflowEdgeArea');
    expect(read('src/index.css')).toContain('data-panel-alignment="center"');
    for (const path of ['src/App.tsx', 'src/components/GroupHeaderActions.tsx']) {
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

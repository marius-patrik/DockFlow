import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { resolvePanelAlignment } from '@dockflow/lib/workbench-options/resolve-settings-batch3';
import { preferredProfileForScheme } from '@dockflow/plugin-preferences/functions/preferred-profile-for-scheme';
import { WORKSPACE_SETTING_KEYS } from '@dockflow/plugin-preferences/functions/workspace-setting-keys';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { parseProfileState, stackPatch, THEME_MANAGED_KEYS } from '@/lib/theme-stack';
import type { SettingField } from '../../../packages/client/src/lib/settings';
import { SETTINGS_SCHEMA } from '../../../packages/client/src/lib/settings-schema';
import { parseCss } from '../../scripts/css-rules';
import { tsStructure } from '../../scripts/ts-structure';

const KEYS = [
  'workbench.panel.alignment',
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

  test('preferred profile: scheme picks its theme only while Theme is System', () => {
    const base = {
      theme: 'system',
      preferredDarkColorTheme: 'vscode',
      preferredLightColorTheme: 'dockflow',
      activeProfileId: 'macos',
    };
    expect(preferredProfileForScheme({ ...base, scheme: 'dark' })).toBe('vscode');
    expect(preferredProfileForScheme({ ...base, scheme: 'light' })).toBe('dockflow');
    expect(preferredProfileForScheme({ ...base, scheme: 'dark', theme: 'dark' })).toBeNull();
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
        'workbench.preferredDarkColorTheme': 'vscode',
        'workbench.preferredLightColorTheme': 'dockflow',
        'appearance.theme': 'light',
      },
      state,
      [],
      'vscode',
    );
    expect(patch['workbench.preferredDarkColorTheme']).toBe('vscode');
    expect(patch['workbench.preferredLightColorTheme']).toBe('dockflow');
    // Ordinary schema keys still reset to defaults on switch.
    expect(patch['appearance.theme']).toBe(SETTING_DEFAULTS['appearance.theme']);
  });
});

describe('panel alignment + preferred themes settings contract', () => {
  test('schema fields and stock defaults; alignment theme-managed, preferred account-level', () => {
    const fields = new Map(
      SETTINGS_SCHEMA.sections.flatMap((section) =>
        section.fields.map((f): [string, SettingField] => [f.key, f]),
      ),
    );
    const defaults: Record<string, string> = {
      'workbench.panel.alignment': 'justify',
      'workbench.preferredDarkColorTheme': '',
      'workbench.preferredLightColorTheme': '',
    };
    for (const key of KEYS) {
      expect(fields.get(key)?.default).toBe(defaults[key]);
      expect(SETTING_DEFAULTS[key]).toBe(defaults[key]);
    }
    expect(fields.get('workbench.panel.alignment')?.options?.map((o) => o.value)).toEqual([
      'left',
      'center',
      'right',
      'justify',
    ]);
    expect(THEME_MANAGED_KEYS).toContain('workbench.panel.alignment');
    expect(WORKSPACE_SETTING_KEYS).toContain('workbench.panel.alignment');
  });

  test('consumers read the settings', () => {
    const read = (path: string) =>
      readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
    expect(tsStructure(read('packages/lib/src/settings.ts')).stringLiterals).toContain(
      'workbench.panel.alignment',
    );
    const app = tsStructure(read('packages/client/src/App.tsx'));
    expect(app.stringLiterals).toContain('workbench.preferredDarkColorTheme');
    expect(app.stringLiterals).toContain('workbench.preferredLightColorTheme');
    expect(
      tsStructure(read('packages/client/src/components/GroupHeaderActions.tsx')).identifiers,
    ).toContain('dockflowEdgeArea');
    expect(
      parseCss(read('packages/client/src/index.css')).hasSelector(
        '[data-panel-alignment="center"]',
      ),
    ).toBe(true);
  });
});

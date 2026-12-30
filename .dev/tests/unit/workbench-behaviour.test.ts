import { describe, expect, test } from 'bun:test';
import { keyboardNavMatch } from '@dockflow/plugin-preferences/functions/keyboard-nav-match';
import { resolveCustomTitleBarVisibility } from '@dockflow/plugin-preferences/functions/resolve-custom-title-bar-visibility';
import { resolveListKeyboardNavigation } from '@dockflow/plugin-preferences/functions/resolve-list-keyboard-navigation';
import { resolveSecondarySidebarDefaultVisibility } from '@dockflow/plugin-preferences/functions/resolve-secondary-sidebar-default-visibility';
import { WORKSPACE_SETTING_KEYS } from '@dockflow/plugin-preferences/functions/workspace-setting-keys';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { THEME_MANAGED_KEYS } from '@/lib/theme-stack';
import type { SettingField } from '../../../packages/client/src/lib/settings';
import { SETTINGS_SCHEMA } from '../../../packages/client/src/lib/settings-schema';
import { readSourceWithParts } from './read-source-with-parts';

const KEYS = [
  'workbench.activityBarCompact',
  'workbench.listKeyboardNavigation',
  'workbench.secondarySideBarDefaultVisibility',
  'workbench.viewAlwaysShowHeaderActions',
  'chat.commandCenterEnabled',
  'window.customTitleBarVisibility',
] as const;

describe('workbench behaviour resolvers', () => {
  test('list keyboard navigation: known modes pass, junk is highlight', () => {
    expect(resolveListKeyboardNavigation('simple')).toBe('simple');
    expect(resolveListKeyboardNavigation('filter')).toBe('filter');
    expect(resolveListKeyboardNavigation('highlight')).toBe('highlight');
    expect(resolveListKeyboardNavigation(undefined)).toBe('highlight');
    expect(resolveListKeyboardNavigation('automatic')).toBe('highlight');
  });

  test('secondary sidebar default visibility: visible only when exact', () => {
    expect(resolveSecondarySidebarDefaultVisibility('visible')).toBe('visible');
    expect(resolveSecondarySidebarDefaultVisibility('hidden')).toBe('hidden');
    expect(resolveSecondarySidebarDefaultVisibility(null)).toBe('hidden');
    expect(resolveSecondarySidebarDefaultVisibility(true)).toBe('hidden');
  });

  test('custom title bar visibility: known modes pass, junk is auto', () => {
    expect(resolveCustomTitleBarVisibility('never')).toBe('never');
    expect(resolveCustomTitleBarVisibility('windowed')).toBe('windowed');
    expect(resolveCustomTitleBarVisibility('auto')).toBe('auto');
    expect(resolveCustomTitleBarVisibility(0)).toBe('auto');
  });

  test('keyboard nav match folds case and diacritics, empty never matches', () => {
    const names = ['src', 'Články.md', 'README.md', 'čtení.txt'];
    expect(keyboardNavMatch('rea', names)).toBe(2);
    expect(keyboardNavMatch('cla', names)).toBe(1);
    expect(keyboardNavMatch('ČTE', names)).toBe(3);
    expect(keyboardNavMatch('', names)).toBe(-1);
    expect(keyboardNavMatch('zzz', names)).toBe(-1);
  });
});

describe('workbench behaviour settings contract', () => {
  test('schema fields, stock defaults, theme-managed, workspace keys', () => {
    const fields = new Map(
      SETTINGS_SCHEMA.sections.flatMap((section) =>
        section.fields.map((f): [string, SettingField] => [f.key, f]),
      ),
    );
    const defaults: Record<string, string | boolean> = {
      'workbench.activityBarCompact': false,
      'workbench.listKeyboardNavigation': 'highlight',
      'workbench.secondarySideBarDefaultVisibility': 'hidden',
      'workbench.viewAlwaysShowHeaderActions': false,
      'chat.commandCenterEnabled': true,
      'window.customTitleBarVisibility': 'auto',
    };
    for (const key of KEYS) {
      expect(fields.get(key)?.default).toBe(defaults[key]);
      expect(SETTING_DEFAULTS[key]).toBe(defaults[key]);
      expect(THEME_MANAGED_KEYS).toContain(key);
      expect(WORKSPACE_SETTING_KEYS).toContain(key);
    }
    expect(fields.get('workbench.listKeyboardNavigation')?.options?.map((o) => o.value)).toEqual([
      'simple',
      'highlight',
      'filter',
    ]);
    expect(fields.get('window.customTitleBarVisibility')?.options?.map((o) => o.value)).toEqual([
      'auto',
      'never',
      'windowed',
    ]);
  });

  test('consumers read the settings, no profile branches', () => {
    const read = readSourceWithParts;
    expect(read('packages/client/src/components/PinnedApps.tsx')).toContain(
      'workbench.activityBarCompact',
    );
    expect(read('plugins/explorer/components/FileTree.tsx')).toContain(
      'workbench.listKeyboardNavigation',
    );
    expect(read('packages/client/src/App.tsx')).toContain(
      'workbench.secondarySideBarDefaultVisibility',
    );
    expect(read('packages/client/src/lib/apply-settings.ts')).toContain(
      'workbench.viewAlwaysShowHeaderActions',
    );
    expect(read('packages/client/src/components/command-centre.tsx')).toContain(
      'chat.commandCenterEnabled',
    );
    expect(read('packages/client/src/components/TitleBar.tsx')).toContain(
      'window.customTitleBarVisibility',
    );
  });
});

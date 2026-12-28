import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parseYaml } from '@/lib/parse-yaml';
import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import { THEME_MANAGED_KEYS } from '@/lib/theme-stack';
import { incrementalName } from '@/lib/workbench-options/incremental-name';
import { resolveIncrementalNaming } from '@/lib/workbench-options/resolve-incremental-naming';
import { resolveMenuBarVisibility } from '@/lib/workbench-options/resolve-menu-bar-visibility';
import { resolveTreeExpandMode } from '@/lib/workbench-options/resolve-tree-expand-mode';
import { WORKSPACE_SETTING_KEYS } from '@/lib/workbench-options/workspace-setting-keys';
import schemaJsonYaml from '../../settings.yaml';

const schemaJson: any = parseYaml(schemaJsonYaml);

const KEYS = [
  'window.menuBarVisibility',
  'window.commandCenter',
  'workbench.statusBarVisible',
  'workbench.treeExpandMode',
  'workbench.listHorizontalScrolling',
  'explorer.incrementalNaming',
] as const;

describe('workbench chrome resolvers', () => {
  test('menu bar visibility: known modes pass, junk is classic', () => {
    expect(resolveMenuBarVisibility('compact')).toBe('compact');
    expect(resolveMenuBarVisibility('toggle')).toBe('toggle');
    expect(resolveMenuBarVisibility('hidden')).toBe('hidden');
    expect(resolveMenuBarVisibility('classic')).toBe('classic');
    expect(resolveMenuBarVisibility(undefined)).toBe('classic');
    expect(resolveMenuBarVisibility('invisible')).toBe('classic');
    expect(resolveMenuBarVisibility(true)).toBe('classic');
  });

  test('tree expand mode: doubleClick only when exact', () => {
    expect(resolveTreeExpandMode('doubleClick')).toBe('doubleClick');
    expect(resolveTreeExpandMode('singleClick')).toBe('singleClick');
    expect(resolveTreeExpandMode(null)).toBe('singleClick');
    expect(resolveTreeExpandMode('double')).toBe('singleClick');
  });

  test('incremental naming: simple/disabled exact, junk is smart', () => {
    expect(resolveIncrementalNaming('simple')).toBe('simple');
    expect(resolveIncrementalNaming('disabled')).toBe('disabled');
    expect(resolveIncrementalNaming('smart')).toBe('smart');
    expect(resolveIncrementalNaming(0)).toBe('smart');
  });

  test('simple incremental name uniquifies without extension inference', () => {
    expect(incrementalName('file')).toBe('untitled');
    expect(incrementalName('folder')).toBe('new-folder');
    expect(incrementalName('file', [{ name: 'untitled' }, { name: 'app.ts' }])).toBe('untitled-2');
    expect(
      incrementalName('file', [{ name: 'Untitled' }, { name: 'untitled-2' }, { name: 3 }]),
    ).toBe('untitled-3');
    expect(incrementalName('folder', [{ name: 'new-folder' }])).toBe('new-folder-2');
  });
});

describe('workbench chrome settings contract', () => {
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
      'window.menuBarVisibility': 'classic',
      'window.commandCenter': true,
      'workbench.statusBarVisible': true,
      'workbench.treeExpandMode': 'singleClick',
      'workbench.listHorizontalScrolling': false,
      'explorer.incrementalNaming': 'smart',
    };
    for (const key of KEYS) {
      expect(fields.get(key)?.default).toBe(defaults[key]);
      expect(SETTING_DEFAULTS[key]).toBe(defaults[key]);
      expect(THEME_MANAGED_KEYS).toContain(key);
      expect(WORKSPACE_SETTING_KEYS).toContain(key);
    }
    expect(fields.get('window.menuBarVisibility')?.options?.map((o) => o.value)).toEqual([
      'classic',
      'compact',
      'toggle',
      'hidden',
    ]);
  });

  test('VS Code profile ships simple incremental naming as layout data', () => {
    const layout = parseYaml(readFileSync('profiles/vscode/layout.yaml', 'utf8')) as {
      settings: Record<string, unknown>;
    };
    expect(layout.settings['explorer.incrementalNaming']).toBe('simple');
  });

  test('consumers read the settings (no profile branches)', () => {
    const read = (path: string) => readFileSync(path, 'utf8');
    expect(read('src/components/shell-elements.tsx')).toContain('window.menuBarVisibility');
    expect(read('src/components/Omnibar.tsx')).toContain('window.commandCenter');
    expect(read('src/components/AppFooter.tsx')).toContain('workbench.statusBarVisible');
    const tree = read('src/components/FileTree.tsx');
    expect(tree).toContain('workbench.treeExpandMode');
    expect(tree).toContain('workbench.listHorizontalScrolling');
    expect(tree).toContain('explorer.incrementalNaming');
    for (const path of [
      'src/components/shell-elements.tsx',
      'src/components/Omnibar.tsx',
      'src/components/AppFooter.tsx',
      'src/components/FileTree.tsx',
    ]) {
      expect(read(path)).not.toMatch(/profile\s*===|===\s*['"]vscode['"]/);
    }
  });
});
import type { SettingField } from '../../src/lib/settings';
import { SETTINGS_SCHEMA } from '../../src/lib/settings-schema';
    const fields = new Map(
      SETTINGS_SCHEMA.sections.flatMap((section) =>
        section.fields.map((f): [string, SettingField] => [f.key, f]),
    const defaults: Record<string, unknown> = {
    const layout = JSON.parse(readFileSync('profiles/vscode/layout.json', 'utf8')) as {
import schemaJson from '../../settings.json';
      schemaJson.sections.flatMap((section) => section.fields.map((f) => [f.key, f])),
    const layout = JSON.parse(readFileSync('.data/resourcepacks/vscode/layouts/vscode.json', 'utf8')) as {

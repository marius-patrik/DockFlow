import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { contextGroupLabel } from '../../../packages/client/src/lib/context-group-label';
import { contextGroupOrder } from '../../../packages/client/src/lib/context-group-order';
import {
  CONTEXT_MENU_CATALOG,
  CONTEXT_MENU_SECTIONS,
  contextMenuSectionsForContext,
  dockflowContextMenuDefaults,
  EMPTY_CONTEXT_MENU_CONFIG,
  EXPLORER_CONTEXT_ACTIONS,
  EXPLORER_CONTEXT_MENU_SECTIONS,
} from '../../../packages/client/src/lib/context-menu-config';
import { customizeContextActions } from '../../../packages/client/src/lib/customize-context-actions';
import { fillContextTemplate } from '../../../packages/client/src/lib/fill-context-template';
import { mergeContextMenuConfigs } from '../../../packages/client/src/lib/merge-context-menu-configs';
import { parseContextMenuConfig } from '../../../packages/client/src/lib/parse-context-menu-config';
import { parseYaml } from '../../../packages/client/src/lib/parse-yaml';
import { resolveContextMenuSections } from '../../../packages/client/src/lib/resolve-context-menu-sections';
import type { ToolbarAction } from '../../../packages/client/src/lib/toolbar';

const actions: ToolbarAction[] = [
  { id: 'file.open', label: 'Open' },
  { id: 'file.rename', label: 'Rename' },
  { id: 'file.delete', label: 'Delete', group: 'Panel' },
  {
    id: 'file.more',
    label: 'More',
    submenu: [
      { id: 'file.copy-path', label: 'Copy path' },
      { id: 'file.reveal', label: 'Reveal' },
    ],
  },
];

describe('parseContextMenuConfig', () => {
  test('garbage parses to empty config', () => {
    expect(parseContextMenuConfig(null)).toEqual(EMPTY_CONTEXT_MENU_CONFIG);
    expect(parseContextMenuConfig('nope')).toEqual(EMPTY_CONTEXT_MENU_CONFIG);
    expect(parseContextMenuConfig({ targets: 'x', customActions: 42 }).customActions).toEqual([]);
  });

  test('invalid custom actions are dropped, valid kept trimmed', () => {
    const config = parseContextMenuConfig({
      customActions: [
        { id: ' git ', label: ' Git status ', kind: 'shell', value: 'git status' },
        { id: '', label: 'X', kind: 'shell', value: 'x' },
        { id: 'bad-kind', label: 'X', kind: 'explode', value: 'x' },
        { id: 'no-value', label: 'X', kind: 'url', value: '' },
      ],
    });
    expect(config.customActions).toHaveLength(1);
    expect(config.customActions[0]).toMatchObject({ id: 'git', label: 'Git status' });
  });

  test('non-string entries are sanitised out of target config', () => {
    const config = parseContextMenuConfig({
      targets: { file: { hidden: ['file.delete', 7, null], labels: { 'file.open': 3 } } },
    });
    expect(config.targets.file?.hidden).toEqual(['file.delete']);
    expect(config.targets.file?.labels).toBeUndefined();
  });
});

describe('customizeContextActions', () => {
  test('empty config is identity', () => {
    expect(customizeContextActions(actions, 'file', EMPTY_CONTEXT_MENU_CONFIG)).toEqual(actions);
  });

  test('hidden via * and scope, rename, regroup, reorder', () => {
    const config = parseContextMenuConfig({
      targets: {
        '*': { hidden: ['file.delete'] },
        file: {
          order: ['file.rename', 'file.open'],
          labels: { 'file.rename': 'Rename…' },
          groups: { 'file.rename': 'Edit' },
        },
      },
    });
    const result = customizeContextActions(actions, 'file', config);
    expect(result.map((a) => a.id)).toEqual(['file.rename', 'file.open', 'file.more']);
    expect(result[0]).toMatchObject({ label: 'Rename…', group: 'Edit' });
    // Other scopes only see the * layer.
    expect(customizeContextActions(actions, 'folder', config).map((a) => a.id)).toEqual([
      'file.open',
      'file.rename',
      'file.more',
    ]);
  });

  test('submenu entries customise recursively; empty submenus drop', () => {
    const config = parseContextMenuConfig({
      targets: { file: { hidden: ['file.copy-path', 'file.reveal'] } },
    });
    const result = customizeContextActions(actions, 'file', config);
    expect(result.some((a) => a.id === 'file.more')).toBe(false);
  });

  test('input actions are not mutated', () => {
    const config = parseContextMenuConfig({
      targets: { file: { labels: { 'file.open': 'Open it' } } },
    });
    customizeContextActions(actions, 'file', config);
    expect(actions[0]!.label).toBe('Open');
  });
});

describe('mergeContextMenuConfigs', () => {
  test('top layer wins per field, labels merge, custom actions merge by id', () => {
    const base = parseContextMenuConfig({
      targets: { file: { hidden: ['a'], labels: { x: 'X', y: 'Y' } } },
      customActions: [{ id: 'git', label: 'Git', kind: 'shell', value: 'git status' }],
    });
    const top = parseContextMenuConfig({
      targets: { file: { labels: { y: 'Why' } } },
      customActions: [{ id: 'git', label: 'GS', kind: 'shell', value: 'git status -sb' }],
    });
    const merged = mergeContextMenuConfigs(base, top);
    expect(merged.targets.file?.hidden).toEqual(['a']);
    expect(merged.targets.file?.labels).toEqual({ x: 'X', y: 'Why' });
    expect(merged.customActions).toHaveLength(1);
    expect(merged.customActions[0]!.label).toBe('GS');
  });
});

describe('group label/order + templates', () => {
  const config = parseContextMenuConfig({
    targets: {
      '*': { groupLabels: { panel: 'Tools' } },
      file: { groupOrder: ['Edit', 'panel'], groupLabels: { panel: 'File tools' } },
    },
  });

  test('scope group label beats global, falls back to group name', () => {
    expect(contextGroupLabel('panel', 'file', config)).toBe('File tools');
    expect(contextGroupLabel('panel', 'folder', config)).toBe('Tools');
    expect(contextGroupLabel('Window', 'file', config)).toBe('Window');
  });

  test('group order is scope-specific', () => {
    expect(contextGroupOrder('file', config)).toEqual(['Edit', 'panel']);
    expect(contextGroupOrder('folder', config)).toBeUndefined();
  });

  test('templates fill payload + label, unknown keys stay literal', () => {
    expect(fillContextTemplate('cat {path} # {label} {missing}', { path: 'a/b.ts' }, 'b.ts')).toBe(
      'cat a/b.ts # b.ts {missing}',
    );
  });
});

describe('context menu catalog', () => {
  test('tab catalog lists close-saved, copy path/relative and reveal for the settings editor', () => {
    const tabIds = (CONTEXT_MENU_CATALOG.tab ?? []).map((entry) => entry.id);
    expect(tabIds).toContain('tab.close-saved');
    expect(tabIds).toContain('tab.copy-path');
    expect(tabIds).toContain('tab.copy-relative-path');
    expect(tabIds).toContain('tab.reveal-in-explorer');
  });

  test('file/folder catalogues derive from the registry with default groups', () => {
    for (const scope of ['file', 'folder'] as const) {
      const expected = EXPLORER_CONTEXT_ACTIONS.filter((action) =>
        action.targets.includes(scope),
      ).map((action) => ({ id: action.id, label: action.label, group: action.group }));
      expect(CONTEXT_MENU_CATALOG[scope]).toEqual(expected);
    }
    // Secondary actions carry their default submenu group.
    expect(
      (CONTEXT_MENU_CATALOG.file ?? []).find((entry) => entry.id === 'file.new-file')?.group,
    ).toBe('New');
  });
});

describe('canonical registry derivation', () => {
  test('per-context sections come from the registry, generic is the fallback', () => {
    expect(contextMenuSectionsForContext('input')).toContain('clipboard');
    expect(contextMenuSectionsForContext('no-such-context')).toEqual(
      contextMenuSectionsForContext('generic'),
    );
    for (const sections of [
      contextMenuSectionsForContext('editor'),
      contextMenuSectionsForContext('tab'),
      contextMenuSectionsForContext('chrome'),
    ]) {
      for (const section of sections) expect(CONTEXT_MENU_SECTIONS).toContain(section);
    }
  });

  test('dockflow profile yaml is exactly the registry derivation', () => {
    const raw = parseYaml<{ settings: Record<string, unknown> }>(
      readFileSync('.data/resourcepacks/dockflow/profiles/context-menu.yaml', 'utf8'),
    );
    expect(parseContextMenuConfig(raw.settings['general.contextMenu'])).toEqual(
      dockflowContextMenuDefaults(),
    );
  });

  test('explorer menus keep only explorer sections; user config re-shows shell sections', () => {
    const defaults = dockflowContextMenuDefaults();
    for (const scope of ['file', 'folder']) {
      const resolved = resolveContextMenuSections(
        scope,
        defaults,
        contextMenuSectionsForContext('generic'),
      );
      expect(resolved.map((section) => section.id)).toEqual([...EXPLORER_CONTEXT_MENU_SECTIONS]);
      expect(resolved.find((section) => section.id === 'clipboard')?.root).toBe(true);
    }
    const user = parseContextMenuConfig({
      targets: { file: { hiddenSections: [], groups: { 'file.new-file': 'primary' } } },
    });
    const merged = mergeContextMenuConfigs(defaults, user);
    const ids = resolveContextMenuSections(
      'file',
      merged,
      contextMenuSectionsForContext('generic'),
    ).map((section) => section.id);
    expect(ids).toContain('window');
    expect(ids).toContain('app');
    // Regrouping back to primary still works over the profile defaults.
    const customized = customizeContextActions(
      [{ id: 'file.new-file', label: 'New file', group: 'New' }],
      'file',
      merged,
    );
    expect(customized[0]?.group).toBe('primary');
  });
});

describe('resolveContextMenuSections', () => {
  const canonical = ['target', 'clipboard', 'window', 'layout', 'view', 'app'];

  test('clipboard is always present at root, even if config hides/demotes it', () => {
    const config = parseContextMenuConfig({
      targets: { file: { hiddenSections: ['clipboard', 'window'] } },
    });
    const resolved = resolveContextMenuSections('file', config, canonical);
    expect(resolved.map((section) => section.id)).toEqual([
      'target',
      'clipboard',
      'layout',
      'view',
      'app',
    ]);
    expect(resolved.find((section) => section.id === 'clipboard')?.root).toBe(true);
  });

  test('sections order + rootSections from scope, hidden union with *', () => {
    const config = parseContextMenuConfig({
      targets: {
        '*': { hiddenSections: ['app'] },
        tab: {
          sections: ['clipboard', 'target'],
          hiddenSections: ['view'],
          rootSections: ['window'],
        },
      },
    });
    const resolved = resolveContextMenuSections('tab', config, canonical);
    expect(resolved.map((section) => section.id)).toEqual([
      'clipboard',
      'target',
      'window',
      'layout',
    ]);
    expect(resolved.find((section) => section.id === 'window')?.root).toBe(true);
    expect(resolved.find((section) => section.id === 'layout')?.root).toBe(false);
  });

  test('top layer explicit empty hiddenSections re-shows profile-hidden sections', () => {
    const profile = parseContextMenuConfig({
      targets: { file: { hiddenSections: ['window', 'app'] } },
    });
    const user = parseContextMenuConfig({ targets: { file: { hiddenSections: [] } } });
    const merged = mergeContextMenuConfigs(profile, user);
    expect(
      resolveContextMenuSections('file', merged, canonical).map((section) => section.id),
    ).toEqual(canonical);
  });
});

describe('shipped profile context menus', () => {
  const profiles = ['dockflow', 'windows', 'macos', 'vscode', 'claude', 'chatgpt', 'windows-xp'];

  test('every profile parses and keeps clipboard at root for every scope', async () => {
    for (const profile of profiles) {
      const raw = parseYaml<{ settings: Record<string, unknown> }>(
        readFileSync(`.data/resourcepacks/${profile}/profiles/context-menu.yaml`, 'utf8'),
      );
      const config = parseContextMenuConfig(raw.settings['general.contextMenu']);
      for (const scope of ['file', 'folder', 'tab', 'editor', 'input', 'empty', 'chrome']) {
        const resolved = resolveContextMenuSections(scope, config, CONTEXT_MENU_SECTIONS);
        const clipboard = resolved.find((section) => section.id === 'clipboard');
        expect(clipboard?.root).toBe(true);
      }
      // No shipped profile hides a clipboard option.
      for (const target of Object.values(config.targets)) {
        expect((target.hidden ?? []).some((id) => id.startsWith('clipboard.'))).toBe(false);
      }
    }
  });

  test('windows/macos/vscode hide Dockflow shell submenus on file/tab/editor', async () => {
    for (const profile of ['windows', 'macos', 'vscode']) {
      const raw = parseYaml<{ settings: Record<string, unknown> }>(
        readFileSync(`.data/resourcepacks/${profile}/profiles/context-menu.yaml`, 'utf8'),
      );
      const config = parseContextMenuConfig(raw.settings['general.contextMenu']);
      for (const scope of ['file', 'tab', 'editor']) {
        const ids = resolveContextMenuSections(scope, config, CONTEXT_MENU_SECTIONS).map(
          (section) => section.id,
        );
        expect(
          ids.filter((id) =>
            ['window', 'layout', 'view', 'app', 'panel', 'contributions'].includes(id),
          ),
        ).toEqual([]);
        expect(ids).toContain('clipboard');
      }
    }
  });
});

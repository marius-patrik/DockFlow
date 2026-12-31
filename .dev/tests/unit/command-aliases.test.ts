import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { EDITOR_ACTION_COMMANDS } from '@dockflow/plugin-code/functions/editor-actions';
import {
  danglingAliasTargets,
  VSCODE_COMMAND_ALIASES,
} from '@dockflow/plugin-code/functions/vscode-command-aliases';
import { bindingFor } from '@/lib/binding-for';
import { conflictsFor } from '@/lib/conflicts-for';
import { handleBinding } from '@/lib/handle-binding';
import { PANEL_IDS } from '@/lib/layout/panel-ids';
import { listCommands } from '@/lib/list-commands';
import { parseYaml } from '@/lib/parse-yaml';
import { registerCommand } from '@/lib/register-command';
import { registerCommandAlias } from '@/lib/register-command-alias';
import { resolveCommandId } from '@/lib/resolve-command-id';
import { runCommandById } from '@/lib/run-command-by-id';
import { setBindingOverrides } from '@/lib/set-binding-overrides';
import { THEME_MANAGED_KEYS } from '@/lib/theme-stack';

describe('command aliases', () => {
  test('alias runs target, resolves ids, appears in listCommands', () => {
    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'test.target',
        label: 'Target',
        category: 'Test',
        defaultBinding: 'mod+b',
        handler: () => ran.push('target'),
      }),
      registerCommandAlias({
        id: 'workbench.action.testAlias',
        label: 'Test Alias',
        category: 'View',
        targetId: 'test.target',
      }),
    ];
    try {
      expect(resolveCommandId('workbench.action.testAlias')).toBe('test.target');
      expect(runCommandById('workbench.action.testAlias')).toBe(true);
      expect(ran).toEqual(['target']);
      const listed = listCommands().find((c) => c.id === 'workbench.action.testAlias');
      expect(listed?.aliasOf).toBe('test.target');
      expect(listed?.label).toBe('Test Alias');
    } finally {
      for (const dispose of disposers) dispose();
    }
  });

  test('overrides can bind alias id or target id; alias/target share is not a conflict', () => {
    const disposers = [
      registerCommand({
        id: 'test.bound',
        label: 'Bound',
        category: 'Test',
        defaultBinding: 'mod+b',
        handler: () => {},
      }),
      registerCommandAlias({
        id: 'workbench.action.boundAlias',
        label: 'Bound Alias',
        category: 'View',
        targetId: 'test.bound',
      }),
    ];
    try {
      setBindingOverrides({ 'workbench.action.boundAlias': 'mod+b' });
      expect(bindingFor('workbench.action.boundAlias')).toBe('mod+b');
      expect(conflictsFor('mod+b', 'workbench.action.boundAlias')).toEqual([]);
      expect(conflictsFor('mod+b', 'test.bound')).toEqual([]);
      // Unbinding via '' wins over defaults.
      setBindingOverrides({ 'test.bound': '' });
      expect(bindingFor('test.bound')).toBe('');
    } finally {
      setBindingOverrides({});
      for (const dispose of disposers) dispose();
    }
  });

  test('bound alias key fires target; alias with missing target does not swallow key', () => {
    const ran: string[] = [];
    const disposers = [
      registerCommand({
        id: 'test.keyed',
        label: 'Keyed',
        category: 'Test',
        defaultBinding: '',
        handler: () => ran.push('keyed'),
      }),
      registerCommandAlias({
        id: 'workbench.action.keyedAlias',
        label: 'Keyed Alias',
        category: 'View',
        targetId: 'test.keyed',
      }),
      registerCommandAlias({
        id: 'workbench.action.orphanAlias',
        label: 'Orphan',
        category: 'View',
        targetId: 'test.missing',
      }),
    ];
    try {
      setBindingOverrides({
        'workbench.action.keyedAlias': 'mod+shift+p',
        'workbench.action.orphanAlias': 'mod+shift+o',
      });
      expect(handleBinding('mod+shift+p')).toBe(true);
      expect(ran).toEqual(['keyed']);
      expect(handleBinding('mod+shift+o')).toBe(false);
      expect(runCommandById('workbench.action.orphanAlias')).toBe(false);
    } finally {
      setBindingOverrides({});
      for (const dispose of disposers) dispose();
    }
  });

  test('VS Code catalogue: unique ids, no default bindings, real target shapes', () => {
    const ids = VSCODE_COMMAND_ALIASES.map((alias) => alias.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const alias of VSCODE_COMMAND_ALIASES) {
      expect(alias.defaultBinding).toBeUndefined();
      expect(alias.targetId).not.toBe(alias.id);
      expect(alias.label.length).toBeGreaterThan(0);
      expect(alias.category.length).toBeGreaterThan(0);
    }
    expect(ids).toContain('workbench.action.showCommands');
    expect(ids).toContain('git.sync');
    // Batch 2: workbench commands with real handlers.
    for (const id of [
      'workbench.action.toggleFullScreen',
      'workbench.view.search',
      'workbench.action.files.openFile',
      'workbench.action.files.saveAll',
      'workbench.action.openSettingsJson',
      'workbench.action.openKeybindingsJson',
      'workbench.action.selectIconTheme',
      'workbench.action.manageProfiles',
      'workbench.profiles.switchProfile',
      'workbench.action.toggleActivityBarVisibility',
    ]) {
      expect(ids).toContain(id);
    }
    // Batch 3: navigation/search/terminal/window/git with handlers.
    for (const id of [
      'workbench.action.gotoLine',
      'workbench.action.gotoSymbol',
      'workbench.action.findInFiles',
      'workbench.action.replaceInFiles',
      'workbench.action.terminal.new',
      'workbench.action.createTerminalEditor',
      'workbench.action.focusFirstEditorGroup',
      'workbench.action.navigateBack',
      'workbench.action.navigateForward',
      'workbench.action.openRecent',
      'workbench.action.newWindow',
      'workbench.action.closeWindow',
      'workbench.action.movePanelToSecondarySideBar',
      'git.branch',
      'git.checkout',
      'git.stash',
      'git.merge',
    ]) {
      expect(ids).toContain(id);
    }
    // Batch 4: extensions/open-folder/tasks/snippets/sync/updates/symbols.
    for (const id of [
      'workbench.view.extensions',
      'workbench.action.files.openFolder',
      'workbench.action.tasks.runTask',
      'workbench.action.configureSnippets',
      'workbench.action.sync.configure',
      'workbench.action.checkForUpdates',
      'workbench.action.showAllSymbols',
    ]) {
      expect(ids).toContain(id);
    }
    // No-handler commands are not faked (no debug-adapter surface).
    expect(ids.filter((id) => id.includes('debug'))).toEqual([]);
  });

  test('keybindings are theme-managed and VS Code profile ships the keymap as data', () => {
    expect(THEME_MANAGED_KEYS).toContain('keybindings.overrides');
    const layout = parseYaml<{ settings: Record<string, Record<string, string>> }>(
      readFileSync('.data/resourcepacks/vscode/profiles/keybindings.yaml', 'utf8'),
    );
    const keymap = layout.settings['keybindings.overrides']!;
    expect(keymap['workbench.action.showCommands']).toBe('mod+shift+p');
    expect(keymap['workbench.action.quickOpen']).toBe('mod+p');
    expect(keymap['workbench.action.toggleSidebarVisibility']).toBe('mod+b');
    expect(keymap['workbench.action.terminal.toggleTerminal']).toBe('mod+`');
    expect(keymap['workbench.action.openKeybindings']).toBe('mod+k mod+s');
    // Conflicting Dockflow defaults are unbound in this profile only.
    expect(keymap['git.create-pull-request']).toBe('');
    // Every bound alias exists in the catalogue; editor bindings
    // resolve to the canonical editor-action commands.
    const catalogue = new Set(VSCODE_COMMAND_ALIASES.map((alias) => alias.id));
    const editorCommands = new Set(EDITOR_ACTION_COMMANDS.map(([id]) => id));
    // Registered separately in shell-view-commands (setting flip).
    editorCommands.add('editor.action.toggleWordWrap');
    for (const id of Object.keys(keymap)) {
      if (id.startsWith('workbench.')) expect(catalogue.has(id)).toBe(true);
      if (id.startsWith('editor.')) expect(editorCommands.has(id)).toBe(true);
    }
    expect(keymap['workbench.view.search']).toBe('mod+shift+f');
    expect(keymap['editor.action.formatDocument']).toBe('alt+shift+f');
    expect(keymap['editor.action.marker.next']).toBe('f8');
  });

  test('every VS Code alias target is a registered command (gate, #1820)', async () => {
    // Registered ids derived from the registration sites themselves:
    // literal `id:` values and tuple-first ids in every file that calls
    // registerCommand/useKeyCommand, plus the two generated families
    // (panel.open.<panel> from PANEL_IDS, editor actions from
    // EDITOR_ACTION_COMMANDS). A target outside this set would
    // silently no-op in the palette.
    const registered = new Set<string>([
      ...PANEL_IDS.map((id) => `panel.open.${id}`),
      ...EDITOR_ACTION_COMMANDS.map(([id]) => id),
    ]);
    const walk = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        if (entry.isDirectory()) {
          return ['node_modules', 'hairline', 'react-bits', 'i18n'].includes(entry.name)
            ? []
            : walk(join(dir, entry.name));
        }
        return entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')
          ? [join(dir, entry.name)]
          : [];
      });
    const files = [...walk('packages/client/src'), ...walk('plugins')];
    const sources = await Promise.all(files.map((file) => readFile(file, 'utf8')));
    for (const source of sources) {
      if (!source.includes('registerCommand(') && !source.includes('useKeyCommand(')) continue;
      for (const match of source.matchAll(/\bid:\s*'([^']+)'/g)) {
        if (match[1]) registered.add(match[1]);
      }
      for (const match of source.matchAll(/\[\s*'([a-z][\w.-]*)',\s*'/g)) {
        if (match[1]) registered.add(match[1]);
      }
    }
    expect(danglingAliasTargets(VSCODE_COMMAND_ALIASES, registered)).toEqual([]);
    // Planted proof: the gate names a dangling alias instead of
    // passing it, and passes the same alias once its target registers.
    const planted = [
      ...VSCODE_COMMAND_ALIASES,
      {
        id: 'workbench.action.plantedDangling',
        label: 'Planted Dangling',
        category: 'View',
        targetId: 'view.focus-group-99',
      },
    ];
    expect(danglingAliasTargets(planted, registered).map((alias) => alias.id)).toEqual([
      'workbench.action.plantedDangling',
    ]);
    expect(danglingAliasTargets(planted, new Set([...registered, 'view.focus-group-99']))).toEqual(
      [],
    );
    // The nine formerly dangling targets resolve to real commands.
    for (const target of [
      'panel.open.document',
      'view.focus-group-2',
      'view.focus-group-8',
      'view.focus-last-group',
    ]) {
      expect(registered.has(target)).toBe(true);
    }
  }, 30000);
});

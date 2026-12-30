import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { listCommands } from '@/lib/list-commands';
import { replaceDynamicCommands } from '@/lib/palette/replace-dynamic-commands';
import { parseYaml } from '@/lib/parse-yaml';
import { runCommandById } from '@/lib/run-command-by-id';
import { parseCodeSnippets, SNIPPETS_TEMPLATE } from '@/lib/snippets/parse-code-snippets';
import {
  parseWorkspaceSymbolResults,
  WORKSPACE_SYMBOL_QUERY,
} from '@dockflow/plugin-code/functions/symbols/parse-workspace-symbol-results';
import { parseWorkspaceTasks } from '@dockflow/plugin-code/functions/tasks/parse-workspace-tasks';
import { VSCODE_COMMAND_ALIASES } from '@dockflow/plugin-code/functions/vscode-command-aliases';
import { listCommands, runCommandById } from '@/lib/keybindings';
import { replaceDynamicCommands } from '@/lib/palette/replace-dynamic-commands';
import { parseYaml } from '@/lib/parse-yaml';

describe('vscode commands batch 4', () => {
  test('catalogue has the seven batch-4 ids, debug stays out', () => {
    const ids = VSCODE_COMMAND_ALIASES.map((alias) => alias.id);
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
    for (const id of [
      'workbench.view.debug',
      'workbench.action.debug.start',
      'workbench.action.debug.stop',
      'workbench.action.debug.continue',
      'workbench.action.debug.stepOver',
      'workbench.action.debug.stepInto',
      'workbench.action.debug.stepOut',
    ]) {
      expect(ids.filter((candidate) => candidate === id)).toEqual([]);
    }
  });

  test('VS Code keymap binds batch-4 commands as profile data', () => {
    const layout = parseYaml<{ settings: Record<string, Record<string, string>> }>(
      readFileSync('.data/resourcepacks/vscode/profiles/keybindings.yaml', 'utf8'),
    );
    const keymap = layout.settings['keybindings.overrides']!;
    expect(keymap['workbench.view.extensions']).toBe('mod+shift+x');
    expect(keymap['workbench.action.files.openFolder']).toBe('mod+k mod+o');
    expect(keymap['workbench.action.tasks.runTask']).toBe('mod+shift+b');
    expect(keymap['workbench.action.showAllSymbols']).toBe('mod+t');
  });

  test('parseWorkspaceTasks: package scripts + tasks.json, junk tolerated', () => {
    const tasks = parseWorkspaceTasks(
      JSON.stringify({ scripts: { build: 'bun build', 'test:unit': 'bun test', empty: '' } }),
      `{
        // JSONC comment
        "tasks": [
          { "label": "Deploy prod", "command": "bun", "args": ["run", "deploy", "--flag=a b"] },
          { "label": "build", "command": "make" },
          { "label": "", "command": "true" },
          { "command": "true" },
          "junk"
        ]
      }`,
    );
    expect(tasks.map((task) => [task.id, task.command, task.source])).toEqual([
      ['build', 'bun run build', 'package'],
      ['test-unit', 'bun run test:unit', 'package'],
      ['deploy-prod', "bun run deploy '--flag=a b'", 'tasks-json'],
      ['build-tasks-json', 'make', 'tasks-json'],
    ]);
    expect(parseWorkspaceTasks(null, null)).toEqual([]);
    expect(parseWorkspaceTasks('not json', '{"tasks": 42}')).toEqual([]);
  });

  test('parseCodeSnippets: VS Code format, scope, template round-trips', () => {
    const snippets = parseCodeSnippets(
      JSON.stringify({
        'For loop': {
          prefix: ['for', 'forof'],
          body: ['for (const $1 of $2) {', '\t$0', '}'],
          description: 'For-of loop',
          scope: 'typescript, javascript',
        },
        brokenSnippet: { prefix: 'x' },
        alsoBroken: 'nope',
      }),
    );
    expect(snippets).toEqual([
      {
        name: 'For loop',
        prefixes: ['for', 'forof'],
        body: 'for (const $1 of $2) {\n\t$0\n}',
        description: 'For-of loop',
        scope: ['typescript', 'javascript'],
      },
    ]);
    const template = parseCodeSnippets(SNIPPETS_TEMPLATE);
    expect(template).toHaveLength(1);
    expect(template[0]?.prefixes).toEqual(['clog']);
    expect(parseCodeSnippets(null)).toEqual([]);
    expect(parseCodeSnippets('{junk')).toEqual([]);
  });

  test('parseWorkspaceSymbolResults: definitions only, deduped, capped', () => {
    const symbols = parseWorkspaceSymbolResults([
      { path: 'packages/client/src/a.ts', line: 3, preview: 'export function alpha() {}' },
      { path: 'packages/client/src/a.ts', line: 3, preview: 'export function alpha() {}' },
      { path: 'packages/client/src/b.ts', line: 1, preview: 'const beta = 1;' },
      { path: 'packages/client/src/c.ts', line: null, preview: 'packages/client/src/c.ts' },
      { path: 'packages/client/src/d.ts', line: 9, preview: '  return alpha();' },
      { path: 'packages/client/src/e.ts', line: 2, preview: 'export interface Gamma {}' },
    ]);
    expect(symbols).toEqual([
      { name: 'alpha', kind: 'function', path: 'packages/client/src/a.ts', line: 3 },
      { name: 'beta', kind: 'const', path: 'packages/client/src/b.ts', line: 1 },
      { name: 'Gamma', kind: 'interface', path: 'packages/client/src/e.ts', line: 2 },
    ]);
    expect(WORKSPACE_SYMBOL_QUERY).toContain('function');
  });

  test('replaceDynamicCommands replaces a group wholesale', () => {
    const ran: string[] = [];
    const command = (id: string) => ({
      id,
      label: id,
      category: 'Test',
      defaultBinding: '',
      handler: () => ran.push(id),
    });
    replaceDynamicCommands('test-group', [command('test.dyn-a'), command('test.dyn-b')]);
    expect(runCommandById('test.dyn-a')).toBe(true);
    replaceDynamicCommands('test-group', [command('test.dyn-c')]);
    expect(runCommandById('test.dyn-a')).toBe(false);
    expect(runCommandById('test.dyn-c')).toBe(true);
    expect(ran).toEqual(['test.dyn-a', 'test.dyn-c']);
    expect(listCommands().some((entry) => entry.id === 'test.dyn-b')).toBe(false);
    replaceDynamicCommands('test-group', []);
  });
});

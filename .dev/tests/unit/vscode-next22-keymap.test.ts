import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { EDITOR_ACTION_COMMANDS } from '@/lib/editor-actions';
import { whenClausesAreDisjoint } from '@/lib/keybinding-when/when-clauses-are-disjoint';
import { VSCODE_COMMAND_ALIASES } from '@/lib/vscode-command-aliases';

const YAML_PATH = '.data/resourcepacks/vscode/profiles/keybindings.yaml';
const JSON_PATH = '.data/resourcepacks/vscode/profiles/vscode-keybindings.json';

function overrides(path: string): Record<string, string> {
  const doc = path.endsWith('.yaml')
    ? (parseYaml(readFileSync(path, 'utf8')) as {
        settings: Record<string, Record<string, string>>;
      })
    : (JSON.parse(readFileSync(path, 'utf8')) as {
        settings: Record<string, Record<string, string>>;
      });
  return doc.settings['keybindings.overrides'] ?? {};
}

describe('vscode next22 keymap (§16)', () => {
  test('profile keymap binds the VS Code defaults for existing commands', () => {
    const keymap = overrides(YAML_PATH);
    const expected: Record<string, string> = {
      'workbench.view.search': 'mod+shift+f',
      'workbench.view.extensions': 'mod+shift+x',
      'workbench.action.showAllSymbols': 'mod+t',
      'workbench.action.gotoLine': 'mod+g',
      'workbench.action.gotoSymbol': 'mod+shift+o',
      'workbench.action.replaceInFiles': 'mod+shift+h',
      'workbench.action.navigateBack': 'alt+arrowleft',
      'workbench.action.navigateForward': 'alt+arrowright',
      'workbench.action.toggleFullScreen': 'f11',
      'editor.action.formatDocument': 'alt+shift+f',
      'editor.action.rename': 'f2',
      'editor.action.revealDefinition': 'f12',
      'editor.action.peekDefinition': 'alt+f12',
      'editor.action.goToReferences': 'shift+f12',
      'editor.action.quickFix': 'mod+.',
      'editor.action.commentLine': 'mod+/',
      'editor.action.addSelectionToNextFindMatch': 'mod+d',
      'editor.action.marker.next': 'f8',
      'editor.action.marker.prev': 'shift+f8',
    };
    for (const [id, binding] of Object.entries(expected)) {
      expect(keymap[id]).toBe(binding);
    }
    // Debug stays unbound: no debug-adapter surface to fake.
    expect(Object.keys(keymap).some((id) => id.includes('debug'))).toBe(false);
  });

  test('every bound id resolves and no binding is claimed twice under one when-clause', () => {
    const keymap = overrides(YAML_PATH);
    const doc = parseYaml(readFileSync(YAML_PATH, 'utf8')) as {
      settings: Record<string, Record<string, string>>;
    };
    const whenClauses = doc.settings['keybindings.whenClauses'] ?? {};
    const catalogue = new Set(VSCODE_COMMAND_ALIASES.map((alias) => alias.id));
    const editor = new Set(EDITOR_ACTION_COMMANDS.map(([id]) => id));
    // Registered separately in shell-view-commands (flips the persisted
    // editor.wordWrap setting instead of running a Monaco action).
    editor.add('editor.action.toggleWordWrap');
    const claims = new Map<string, string[]>();
    for (const [id, binding] of Object.entries(keymap)) {
      if (id.startsWith('workbench.')) expect(catalogue.has(id)).toBe(true);
      if (id.startsWith('editor.')) expect(editor.has(id)).toBe(true);
      if (!binding) continue;
      claims.set(binding, [...(claims.get(binding) ?? []), id]);
    }
    for (const claimants of claims.values()) {
      if (claimants.length === 1) continue;
      // A key may repeat only across disjoint scopes: one claimant
      // gated on editorTextFocus, the other ungated (scoped wins in
      // the editor, the ungated command keeps the key off-editor),
      // or two gated claimants whose when-clauses can never both
      // match (f7: wordHighlight vs diffReview on isInDiffEditor).
      expect(claimants).toHaveLength(2);
      const clauses = claimants.map((id) => whenClauses[id] ?? '');
      const scopedVsUngated = [...clauses].sort().join('|') === '|editorTextFocus';
      expect(scopedVsUngated || whenClausesAreDisjoint(clauses[0], clauses[1])).toBe(true);
    }
  });

  test('yaml and json keymaps agree on shared ids; label is VS Code', () => {
    const yamlMap = overrides(YAML_PATH);
    const jsonDoc = JSON.parse(readFileSync(JSON_PATH, 'utf8')) as { label: string };
    const jsonMap = overrides(JSON_PATH);
    expect(jsonDoc.label).toBe('VS Code keybindings');
    for (const [id, binding] of Object.entries(jsonMap)) {
      if (id in yamlMap && id !== 'workbench.action.terminal.toggleTerminal') {
        expect(yamlMap[id]).toBe(binding);
      }
    }
  });

  test('theme-stack imports profile layers from resourcepacks that exist', () => {
    const source = readFileSync('packages/lib/src/theme-stack/part-01.ts', 'utf8');
    for (const match of source.matchAll(
      /from '(\.\.\/\.\.\/\.\.\/\.\.\/\.data\/resourcepacks\/[^']+)'/g,
    )) {
      expect(existsSync(match[1]!.replace('../../../../', ''))).toBe(true);
    }
  });
});

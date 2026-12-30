import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { editorInTabOrder } from '@/lib/editor-tab-cycle';
import { whenClausesAreDisjoint } from '@/lib/keybinding-when/when-clauses-are-disjoint';
import { VSCODE_COMMAND_ALIASES } from '@/lib/vscode-command-aliases';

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

describe('vscode next24 editor cycling (§16/§18)', () => {
  test('tab-order cycling wraps both ends', () => {
    const ids = ['a', 'b', 'c'];
    expect(editorInTabOrder(ids, 'a', 1)).toBe('b');
    expect(editorInTabOrder(ids, 'c', 1)).toBe('a');
    expect(editorInTabOrder(ids, 'a', -1)).toBe('c');
    expect(editorInTabOrder(ids, 'b', -1)).toBe('a');
    expect(editorInTabOrder(['a'], 'a', 1)).toBe('a');
  });

  test('no active / unknown active / empty', () => {
    expect(editorInTabOrder(['a', 'b'], null, 1)).toBe('a');
    expect(editorInTabOrder(['a', 'b'], null, -1)).toBe('b');
    expect(editorInTabOrder(['a', 'b'], 'gone', 1)).toBe('a');
    expect(editorInTabOrder([], 'a', 1)).toBeNull();
  });

  test('aliases target tab-order commands', () => {
    const byId = new Map(VSCODE_COMMAND_ALIASES.map((alias) => [alias.id, alias]));
    expect(byId.get('workbench.action.nextEditor')?.targetId).toBe(
      'window.next-editor-in-tab-order',
    );
    expect(byId.get('workbench.action.previousEditor')?.targetId).toBe(
      'window.previous-editor-in-tab-order',
    );
  });

  test('VS Code keymap binds pagedown/pageup + explicit MRU tab, yaml=json', () => {
    const yamlMap = overrides('.data/resourcepacks/vscode/profiles/keybindings.yaml');
    const jsonMap = overrides('.data/resourcepacks/vscode/profiles/vscode-keybindings.json');
    for (const map of [yamlMap, jsonMap]) {
      expect(map['workbench.action.nextEditor']).toBe('mod+pagedown');
      expect(map['workbench.action.previousEditor']).toBe('mod+pageup');
      expect(map['window.next-editor']).toBe('mod+tab');
      expect(map['window.previous-editor']).toBe('mod+shift+tab');
    }
    // A binding may repeat only across disjoint scopes (one
    // claimant gated on editorTextFocus, the other ungated).
    const doc = parseYaml(
      readFileSync('.data/resourcepacks/vscode/profiles/keybindings.yaml', 'utf8'),
    ) as { settings: Record<string, Record<string, string>> };
    const whenClauses = doc.settings['keybindings.whenClauses'] ?? {};
    const claims = new Map<string, string[]>();
    for (const [id, binding] of Object.entries(yamlMap)) {
      if (!binding) continue;
      claims.set(binding, [...(claims.get(binding) ?? []), id]);
    }
    for (const claimants of claims.values()) {
      if (claimants.length === 1) continue;
      expect(claimants).toHaveLength(2);
      const clauses = claimants.map((id) => whenClauses[id] ?? '');
      const scopedVsUngated = [...clauses].sort().join('|') === '|editorTextFocus';
      expect(scopedVsUngated || whenClausesAreDisjoint(clauses[0], clauses[1])).toBe(true);
    }
  });
});

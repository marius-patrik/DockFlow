import { describe, expect, test } from 'bun:test';
import { findDuplicateBindings } from '@dockflow/plugin-preferences/functions/keybinding-conflict/find-duplicate-bindings';
import { resolveBindingConflict } from '@dockflow/plugin-preferences/functions/keybinding-conflict/resolve-binding-conflict';

describe('resolveBindingConflict', () => {
  test('replace assigns the binding and unbinds every conflict', () => {
    const overrides = { other: 'mod+k', untouched: 'mod+j' };
    const next = resolveBindingConflict(
      overrides,
      'palette',
      'mod+k',
      ['other', 'third'],
      'replace',
      'mod+p',
    );
    expect(next).toEqual({ other: '', untouched: 'mod+j', palette: 'mod+k', third: '' });
    expect(overrides).toEqual({ other: 'mod+k', untouched: 'mod+j' });
  });

  test('swap exchanges bindings with the single conflict', () => {
    const next = resolveBindingConflict({}, 'palette', 'mod+k', ['other'], 'swap', 'mod+p');
    expect(next).toEqual({ palette: 'mod+k', other: 'mod+p' });
  });

  test('swap with several conflicts falls back to unbinding them', () => {
    const next = resolveBindingConflict({}, 'palette', 'mod+k', ['a', 'b'], 'swap', 'mod+p');
    expect(next).toEqual({ palette: 'mod+k', a: '', b: '' });
  });

  test('the command itself in the conflict list never unbinds the new binding', () => {
    const replaced = resolveBindingConflict(
      {},
      'palette',
      'mod+k',
      ['palette', 'other'],
      'replace',
      'mod+p',
    );
    expect(replaced).toEqual({ palette: 'mod+k', other: '' });
    const swapped = resolveBindingConflict({}, 'palette', 'mod+k', ['palette'], 'swap', 'mod+p');
    expect(swapped).toEqual({ palette: 'mod+k' });
  });

  test('a duplicated conflict id still swaps with the single partner', () => {
    const next = resolveBindingConflict(
      {},
      'palette',
      'mod+k',
      ['other', 'other'],
      'swap',
      'mod+p',
    );
    expect(next).toEqual({ palette: 'mod+k', other: 'mod+p' });
  });
});

describe('findDuplicateBindings', () => {
  test('groups shared bindings and ignores unique and unbound commands', () => {
    const duplicates = findDuplicateBindings([
      { id: 'a', binding: 'mod+k' },
      { id: 'b', binding: 'mod+k' },
      { id: 'c', binding: 'mod+j' },
      { id: 'd', binding: '' },
      { id: 'e', binding: '' },
    ]);
    expect([...duplicates.entries()]).toEqual([['mod+k', ['a', 'b']]]);
  });

  test('a command listed twice does not conflict with itself', () => {
    const duplicates = findDuplicateBindings([
      { id: 'a', binding: 'mod+k' },
      { id: 'a', binding: 'mod+k' },
    ]);
    expect(duplicates.size).toBe(0);
  });

  test('disjoint when-clauses are excluded; an unconditional third conflicts with both', () => {
    const disjoint = findDuplicateBindings([
      { id: 'a', binding: 'mod+k', whenClause: "activePanelId == 'terminal'" },
      { id: 'b', binding: 'mod+k', whenClause: "activePanelId != 'terminal'" },
    ]);
    expect(disjoint.size).toBe(0);
    const withThird = findDuplicateBindings([
      { id: 'a', binding: 'mod+k', whenClause: 'editorTextFocus' },
      { id: 'b', binding: 'mod+k', whenClause: '!editorTextFocus' },
      { id: 'c', binding: 'mod+k' },
    ]);
    expect(withThird.get('mod+k')).toEqual(['a', 'b', 'c']);
  });
});

import { describe, expect, test } from 'bun:test';
import { findDuplicateBindings } from '@/lib/keybinding-conflict/find-duplicate-bindings';
import { resolveBindingConflict } from '@/lib/keybinding-conflict/resolve-binding-conflict';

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
    const next = resolveBindingConflict(
      {},
      'palette',
      'mod+k',
      ['a', 'b'],
      'swap',
      'mod+p',
    );
    expect(next).toEqual({ palette: 'mod+k', a: '', b: '' });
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
});

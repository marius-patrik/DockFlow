import { describe, expect, test } from 'bun:test';
import { resolveActionShortcutHint } from '@/lib/menu/resolve-action-shortcut-hint';

const labels: Record<string, string> = {
  'file.save': 'Ctrl+S',
  'edit.undo': 'Ctrl+Z',
  'palette.open': 'Ctrl+K',
};
const bindingLabelFor = (commandId: string) => labels[commandId] ?? '';

describe('resolveActionShortcutHint (VS Code parity §16 menu/tooltip hints)', () => {
  test('live binding wins over a hardcoded contributor shortcut', () => {
    // EditorPanel hardcodes ⌘S; on Windows/Linux (and after a rebind)
    // the hint must show the binding that actually fires.
    expect(resolveActionShortcutHint({ id: 'file.save', shortcut: '⌘S' }, bindingLabelFor)).toBe(
      'Ctrl+S',
    );
    expect(resolveActionShortcutHint({ id: 'edit.undo', shortcut: '⌘Z' }, bindingLabelFor)).toBe(
      'Ctrl+Z',
    );
  });

  test('bound command with no explicit shortcut still gets a hint', () => {
    expect(resolveActionShortcutHint({ id: 'palette.open' }, bindingLabelFor)).toBe('Ctrl+K');
  });

  test('explicit shortcut is the fallback when no command is bound', () => {
    expect(
      resolveActionShortcutHint({ id: 'file.open', shortcut: 'Ctrl+K' }, bindingLabelFor),
    ).toBe('Ctrl+K');
    expect(
      resolveActionShortcutHint({ id: 'editor.find', shortcut: ' ⌘F ' }, bindingLabelFor),
    ).toBe('⌘F');
  });

  test('no binding and no shortcut renders no hint, never an empty chip', () => {
    expect(resolveActionShortcutHint({ id: 'view.panels' }, bindingLabelFor)).toBeUndefined();
    expect(
      resolveActionShortcutHint({ id: 'view.panels', shortcut: '  ' }, bindingLabelFor),
    ).toBeUndefined();
    expect(resolveActionShortcutHint({ id: '', shortcut: 'F5' }, bindingLabelFor)).toBe('F5');
  });

  test('property: hint is the live label if bound, else the trimmed explicit shortcut', () => {
    let seed = 46;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const ids = ['file.save', 'edit.undo', 'palette.open', 'file.open', 'view.panels', ''];
    const shortcuts: Array<string | undefined> = [undefined, '', '  ', '⌘S', ' F5 ', 'Ctrl+P'];
    for (let i = 0; i < 200; i += 1) {
      const id = ids[Math.floor(next() * ids.length)] ?? '';
      const shortcut = shortcuts[Math.floor(next() * shortcuts.length)];
      const live = id.trim() ? (labels[id] ?? '') : '';
      const expected = live || shortcut?.trim() || undefined;
      expect(resolveActionShortcutHint({ id, shortcut }, bindingLabelFor)).toBe(expected);
    }
  });
});

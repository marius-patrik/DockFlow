import { afterEach, describe, expect, test } from 'bun:test';
import { DOCUMENT_SHORTCUTS } from '@dockflow/plugin-document/functions/keyboard-shortcut-catalogue';
import {
  bindingFor,
  bindingsFor,
  defaultBindingFor,
  handleBinding,
  registerCommand,
  setBindingOverrides,
} from '@/lib/keybindings';

/**
 * Cmd/Ctrl+W close-tab contract (issue #1846): native default mod+w,
 * web default mod+alt+w because browsers reserve mod+w for closing the
 * browser tab, user override wins on both shells, and mod+w is still
 * accepted on web where a browser delivers it (app window/fullscreen).
 * The test environment has no Tauri bridge, so dispatch runs as web.
 */

const disposers: Array<() => void> = [];

function registerCloseTab(ran: string[]) {
  disposers.push(
    registerCommand({
      id: 'test.close-panel',
      label: 'Close active panel',
      category: 'Test',
      defaultBinding: 'mod+w',
      webBinding: 'mod+alt+w',
      terminalCtrlPassthrough: true,
      handler: () => ran.push('close'),
    }),
  );
}

afterEach(() => {
  while (disposers.length) disposers.pop()?.();
  setBindingOverrides({});
});

describe('webBinding shell-aware defaults', () => {
  test('effective binding per shell, override wins both', () => {
    registerCloseTab([]);
    expect(defaultBindingFor('test.close-panel', 'native')).toBe('mod+w');
    expect(defaultBindingFor('test.close-panel', 'web')).toBe('mod+alt+w');
    expect(bindingFor('test.close-panel', 'native')).toBe('mod+w');
    expect(bindingFor('test.close-panel', 'web')).toBe('mod+alt+w');
    expect(bindingsFor('test.close-panel', 'native')).toEqual(['mod+w']);
    // Web advertises the fallback but still accepts the reserved chord.
    expect(bindingsFor('test.close-panel', 'web')).toEqual(['mod+alt+w', 'mod+w']);

    setBindingOverrides({ 'test.close-panel': 'mod+shift+x' });
    expect(bindingFor('test.close-panel', 'native')).toBe('mod+shift+x');
    expect(bindingFor('test.close-panel', 'web')).toBe('mod+shift+x');
    expect(bindingsFor('test.close-panel', 'web')).toEqual(['mod+shift+x']);
  });

  test('web dispatch: fallback and delivered mod+w both close, override replaces', () => {
    const ran: string[] = [];
    registerCloseTab(ran);
    expect(handleBinding('mod+alt+w')).toBe(true);
    expect(handleBinding('mod+w')).toBe(true);
    expect(ran).toEqual(['close', 'close']);

    setBindingOverrides({ 'test.close-panel': 'mod+shift+x' });
    expect(handleBinding('mod+w')).toBe(false);
    expect(handleBinding('mod+alt+w')).toBe(false);
    expect(handleBinding('mod+shift+x')).toBe(true);
    expect(ran).toEqual(['close', 'close', 'close']);
  });

  test('macOS terminal Ctrl passthrough leaves the chord unconsumed', () => {
    const ran: string[] = [];
    registerCloseTab(ran);
    expect(handleBinding('mod+w', true, { macTerminalCtrl: true })).toBe(false);
    expect(ran).toEqual([]);
    // Cmd+W (no macTerminalCtrl flag) still closes from the terminal.
    expect(handleBinding('mod+w', true)).toBe(true);
    expect(ran).toEqual(['close']);
  });

  test('commands without webBinding are unchanged on both shells', () => {
    disposers.push(
      registerCommand({
        id: 'test.palette',
        label: 'Palette',
        category: 'Test',
        defaultBinding: 'mod+k',
        handler: () => {},
      }),
    );
    expect(bindingFor('test.palette', 'web')).toBe('mod+k');
    expect(bindingsFor('test.palette', 'web')).toEqual(['mod+k']);
  });

  test('document file-close catalogue carries the same web remap', () => {
    const fileClose = DOCUMENT_SHORTCUTS.find((entry) => entry.slug === 'file-close');
    expect(fileClose?.binding).toBe('mod+w');
    expect(fileClose?.webBinding).toBe('mod+alt+w');
  });
});

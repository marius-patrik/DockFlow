import { describe, expect, test } from 'bun:test';
import * as lib from '@dockflow/lib/keybindings';
import { registerOmnibarFocusHandler } from '@dockflow/lib/omnibar';
import * as client from '@/lib/keybindings';

// #1819: two registries (client shell + @dockflow/lib for plugins)
// diverged — lib-registered commands (omnibar mod+l) never fired in
// the shell, and overrides written through one settings copy were
// invisible to readers of the other. The client modules now present
// one merged registry: lib commands list/dispatch/run through the
// shell, alias/override writes dual-register.
describe('single visible keybinding registry (#1819)', () => {
  test('overrides written via lib are visible and dispatch via client', () => {
    const ran: string[] = [];
    const dispose = client.registerCommand({
      id: 'test.single-registry',
      label: 'Single registry',
      category: 'Test',
      defaultBinding: 'mod+shift+9',
      handler: () => ran.push('ran'),
    });
    const previous = lib.getBindingOverrides();
    try {
      // Settings apply path writes through the lib module.
      lib.setBindingOverrides({ ...previous, 'test.single-registry': 'mod+shift+8' });
      // Keybindings editor reads through the client module: prior
      // overrides are present, so spreading them cannot wipe them.
      expect(client.getBindingOverrides()['test.single-registry']).toBe('mod+shift+8');
      expect(client.bindingFor('test.single-registry')).toBe('mod+shift+8');
      // Shell dispatch (client) honours the override, not the default.
      expect(client.handleBinding('mod+shift+9')).toBe(false);
      expect(client.handleBinding('mod+shift+8')).toBe(true);
      expect(ran).toEqual(['ran']);
    } finally {
      lib.setBindingOverrides(previous);
      dispose();
    }
  });

  test('command registered via lib (omnibar/PDF path) dispatches via client', () => {
    const ran: string[] = [];
    const dispose = lib.registerCommand({
      id: 'test.lib-registered',
      label: 'Lib registered',
      category: 'Test',
      defaultBinding: 'mod+shift+7',
      handler: () => ran.push('ran'),
    });
    try {
      expect(client.listCommands().some((command) => command.id === 'test.lib-registered')).toBe(
        true,
      );
      expect(client.handleBinding('mod+shift+7')).toBe(true);
      expect(ran).toEqual(['ran']);
    } finally {
      dispose();
    }
  });

  test('bindingFromEvent keeps client punctuation behaviour', () => {
    const event = {
      key: '{',
      code: 'BracketLeft',
      metaKey: true,
      ctrlKey: false,
      altKey: false,
      shiftKey: true,
    } as KeyboardEvent;
    expect(lib.bindingFromEvent(event)).toBe('mod+shift+[');
    const angle = { ...event, key: '>', code: 'Unknown' } as KeyboardEvent;
    expect(lib.bindingFromEvent(angle)).toBe('mod+shift+.');
  });

  test('omnibar mod+l dispatches through the shell registry (#1819)', () => {
    let focused = 0;
    const unregister = registerOmnibarFocusHandler(() => {
      focused += 1;
    });
    try {
      expect(client.bindingFor('omnibar.focus')).toBe('mod+l');
      expect(client.handleBinding('mod+l')).toBe(true);
      expect(focused).toBe(1);
    } finally {
      unregister();
    }
  });
});

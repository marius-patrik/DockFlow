import { describe, expect, test } from 'bun:test';
import { resolveWelcomeWatermarkHints } from '../../../packages/client/src/lib/launchpad/resolve-welcome-watermark-hints';

function labelFor(bindings: Record<string, string>): (commandId: string) => string {
  return (commandId) => bindings[commandId] ?? '';
}

describe('resolveWelcomeWatermarkHints', () => {
  test('a profile keymap binding the alias ids wins over the canonical command', () => {
    // VS Code keymap shape: showCommands/quickOpen carry distinct
    // keys over the one canonical palette.open.
    const hints = resolveWelcomeWatermarkHints(
      labelFor({
        'workbench.action.showCommands': 'Ctrl+Shift+P',
        'workbench.action.quickOpen': 'Ctrl+P',
        'workbench.action.terminal.toggleTerminal': 'Ctrl+`',
        'workbench.action.toggleSidebarVisibility': 'Ctrl+B',
        'workbench.action.toggleZenMode': 'Ctrl+K Z',
        'palette.open': 'Ctrl+K',
        'view.toggle-secondary-panel': 'Ctrl+J',
        'view.toggle-sidebar': 'Ctrl+B',
        'view.toggle-zen': 'Ctrl+K Z',
      }),
    );
    expect(hints).toEqual([
      { labelKey: 'launchpad.watermarkCommands', bindingLabel: 'Ctrl+Shift+P' },
      { labelKey: 'launchpad.watermarkFile', bindingLabel: 'Ctrl+P' },
      { labelKey: 'launchpad.watermarkTerminal', bindingLabel: 'Ctrl+`' },
      { labelKey: 'launchpad.watermarkSidebar', bindingLabel: 'Ctrl+B' },
      { labelKey: 'launchpad.watermarkZen', bindingLabel: 'Ctrl+K Z' },
    ]);
  });

  test('canonical bindings are the fallback when no alias is bound', () => {
    const hints = resolveWelcomeWatermarkHints(
      labelFor({
        'palette.open': 'Ctrl+K',
        'view.toggle-secondary-panel': 'Ctrl+J',
        'view.toggle-sidebar': 'Ctrl+B',
        'view.toggle-zen': 'Ctrl+K Z',
      }),
    );
    expect(hints.map((hint) => hint.bindingLabel)).toEqual([
      'Ctrl+K',
      'Ctrl+K',
      'Ctrl+J',
      'Ctrl+B',
      'Ctrl+K Z',
    ]);
  });

  test('terminal.toggle outranks the panel toggle, alias outranks both', () => {
    const canonical = resolveWelcomeWatermarkHints(
      labelFor({ 'terminal.toggle': 'Ctrl+`', 'view.toggle-secondary-panel': 'Ctrl+J' }),
    );
    expect(canonical).toEqual([
      { labelKey: 'launchpad.watermarkTerminal', bindingLabel: 'Ctrl+`' },
    ]);
  });

  test('rows with every candidate unbound are dropped, order kept', () => {
    const hints = resolveWelcomeWatermarkHints(
      labelFor({ 'palette.open': 'Ctrl+K', 'view.toggle-zen': 'Ctrl+K Z' }),
    );
    expect(hints.map((hint) => hint.labelKey)).toEqual([
      'launchpad.watermarkCommands',
      'launchpad.watermarkFile',
      'launchpad.watermarkZen',
    ]);
    expect(resolveWelcomeWatermarkHints(labelFor({}))).toEqual([]);
  });
});

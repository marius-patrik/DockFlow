import { describe, expect, test } from 'bun:test';
import { PANEL_CATALOGUE } from '../../../packages/lib/src/panel-ids';
import { TILING_LAYOUTS } from '../../../packages/lib/src/window-manager/window-types';
import { EDITOR_GROUP_LAYOUTS } from '../../../plugins/code/functions/editor-group-layout';
import { VSCODE_COMMAND_ALIASES } from '../../../plugins/code/functions/vscode-command-aliases';
import {
  collectCommands,
  collectProcedures,
  collectSettings,
  withCarriers,
} from '../../scripts/requirements-inventories';

describe('requirements inventories', () => {
  test('settings inventory covers every section incl. plugins and clipboard', () => {
    const settings = collectSettings();
    const sections = new Set(settings.map((s) => s.section));
    expect([...sections].some((x) => x.endsWith('(plugins)'))).toBe(true);
    expect([...sections].some((x) => x.endsWith('(clipboard)'))).toBe(true);
    expect([...sections].some((x) => x.endsWith('(document)'))).toBe(true);
    expect(new Set(settings.map((s) => `${s.section}:${s.key}`)).size).toBe(settings.length);
  });

  test('command inventory is unique and covers native document/kicad/video', () => {
    const commands = collectCommands();
    expect(new Set(commands.map((c) => c.id)).size).toBe(commands.length);
    expect(commands.some((c) => c.id.startsWith('document.'))).toBe(true);
    expect(commands.some((c) => c.id.startsWith('kicad.') || c.source.includes('kicad'))).toBe(
      true,
    );
    expect(commands.some((c) => c.id.startsWith('video.') || c.source.includes('video'))).toBe(
      true,
    );
  }, 120_000);

  // Issue #1773 rerun: the collector used to miss every tuple-defined
  // and template-generated shell registration (688 of a true 826) and
  // merged a duplicated omnibar.focus silently.
  test('command inventory enumerates tuple, template and dynamic families', () => {
    const commands = collectCommands();
    const byId = new Map(commands.map((c) => [c.id, c]));
    const family = (prefix: string) => commands.filter((c) => c.id.startsWith(prefix));

    // Tuple-defined shell commands, incl. the three the audit missed.
    expect(commands.filter((c) => c.source === 'tuple registry')).toHaveLength(40);
    for (const id of [
      'general.extensions',
      'general.keybindings-json',
      'git.commit-command',
      'help.about',
      'help.whats-new',
      'search.show-replace',
      'view.focus-group-8',
      'view.focus-last-group',
      'window.navigate-back',
      'editor.action.toggleMinimap',
      'editor.action.toggleWordWrap',
    ])
      expect(byId.has(id)).toBe(true);
    expect(byId.get('view.zoom-in')?.binding).toBe('mod+alt+=');
    expect(byId.get('help.whats-new')?.label).toBe("What's new");

    // Template families enumerate their canonical catalogues exactly.
    expect(family('panel.open.')).toHaveLength(PANEL_CATALOGUE.length);
    expect(byId.get('panel.open.code')?.label).toBe('Open Code');
    expect(family('view.editor-layout-')).toHaveLength(EDITOR_GROUP_LAYOUTS.length);
    expect(family('window.tiling-')).toHaveLength(TILING_LAYOUTS.length);
    const generated = (prefix: string) =>
      commands.filter((c) => c.source === 'template registry' && c.id.startsWith(prefix));
    for (const prefix of ['window.focus-', 'window.swap-', 'window.resize-', 'window.move-'])
      expect(generated(prefix)).toHaveLength(4);
    // 9 snap zones; snap-to-display below shares the prefix.
    expect(
      generated('window.snap-').filter((c) => !c.id.startsWith('window.snap-to-')),
    ).toHaveLength(9);
    expect(generated('workspace.switch-')).toHaveLength(9);
    expect(generated('workspace.move-window-')).toHaveLength(9);
    expect(generated('window.apply-layout-preset-')).toHaveLength(9);
    expect(generated('window.snap-to-display-')).toHaveLength(4);
    expect(commands.filter((c) => c.source === 'template registry')).toHaveLength(56);
    // Bindings derived at the registration site survive enumeration.
    expect(byId.get('window.swap-left')?.binding).toBe('mod+alt+shift+left');
    expect(byId.get('window.resize-down')?.binding).toBe('mod+alt+ctrl+down');
    expect(byId.get('workspace.switch-3')?.binding).toBe('mod+ctrl+3');
    expect(byId.get('workspace.move-window-3')?.binding).toBe('mod+ctrl+shift+3');
    expect(byId.get('window.snap-left-half')?.binding).toBe('mod+alt+1');

    // Dynamic user-data families are listed as patterns.
    expect(byId.get('tasks.run.*')?.source).toBe('dynamic registry');
    expect(byId.get('symbol.<path>:<line>')?.category).toBe('Symbols');

    // omnibar.focus is defined once, and every alias target exists.
    expect(commands.filter((c) => c.id === 'omnibar.focus')).toHaveLength(1);
    expect(byId.get('omnibar.focus')?.binding).toBe('mod+l');
    for (const alias of VSCODE_COMMAND_ALIASES) expect(byId.has(alias.targetId)).toBe(true);
  }, 120_000);

  test('tRPC inventory resolves every procedure exactly once', () => {
    const procedures = collectProcedures();
    expect(procedures.filter((p) => p.type.startsWith('unresolved'))).toEqual([]);
    expect(new Set(procedures.map((p) => p.path)).size).toBe(procedures.length);
    const namespaces = new Set(procedures.map((p) => p.path.split('.')[0]));
    for (const ns of ['document', 'kicad', 'video', 'music', 'integrations'])
      expect(namespaces.has(ns)).toBe(true);
  }, 120_000);

  test('regeneration preserves req id carriers', () => {
    const existing =
      '# X <!-- req:x-0001 -->\n\nGenerated by y <!-- req:x-0002 -->\n\n<!-- req:x-0003 -->\n\n| A |\n';
    const rendered = '# X\n\nGenerated by y\n\n| A |\n';
    expect(withCarriers(rendered, existing)).toBe(existing);
  });
});

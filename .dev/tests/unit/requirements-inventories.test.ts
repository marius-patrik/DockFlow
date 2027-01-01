import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { FILE_TYPE_FAMILIES } from '@/lib/file-types';
import { PANEL_CATALOGUE } from '../../../packages/lib/src/panel-ids';
import { TILING_LAYOUTS } from '../../../packages/lib/src/window-manager/window-types';
import { EDITOR_GROUP_LAYOUTS } from '../../../plugins/code/functions/editor-group-layout';
import { VSCODE_COMMAND_ALIASES } from '../../../plugins/code/functions/vscode-command-aliases';
import {
  PDF_SHORTCUTS,
  pdfShortcutAction,
} from '../../../plugins/document/functions/pdf-shortcuts';
import {
  collectCommands,
  collectFileTypes,
  collectProcedures,
  collectSettings,
  handlerFor,
  INVENTORY_FILES,
  withCarriers,
} from '../../scripts/requirements-inventories';
import { parseRequirementsFile } from '../../scripts/requirements-rows';

const root = path.resolve(import.meta.dir, '../../..');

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

  test('handler column is honest: document dispatch, pdf panel scope, video reveal-only', () => {
    const commands = collectCommands();
    const byId = new Map(commands.map((c) => [c.id, c]));
    expect(handlerFor(byId.get('document.bold')!)).toContain('editor dispatch');
    expect(commands.filter((c) => c.source.includes('document catalogue'))).toHaveLength(131);
    expect(commands.filter((c) => handlerFor(c).startsWith('reveal-only'))).toHaveLength(42);
    for (const shortcut of PDF_SHORTCUTS) {
      expect(byId.has(shortcut.id)).toBe(true);
      expect(handlerFor(byId.get(shortcut.id)!)).toContain('panel-scoped');
    }
    const key = (k: string, shiftKey = false) =>
      pdfShortcutAction({ key: k, ctrlKey: false, metaKey: true, shiftKey });
    expect(key('p')).toBe('print');
    expect(key('P', true)).toBe('presentation');
    expect(key('f')).toBe('search');
    expect(key('=')).toBe('zoom-in');
    expect(key('-')).toBe('zoom-out');
    expect(key('H', true)).toBe('highlight');
    expect(key('N', true)).toBe('note');
    expect(key('R', true)).toBe('rotate');
    expect(
      pdfShortcutAction({ key: 'f', ctrlKey: false, metaKey: false, shiftKey: false }),
    ).toBeNull();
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
    for (const panel of PANEL_CATALOGUE)
      expect(byId.get(`panel.open.${panel.id}`)?.label).toBe(`Open ${panel.title}`);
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

  test('file types inventory derives exactly the advertised registry sets', () => {
    const fileTypes = collectFileTypes();
    const byFamily = new Map<string, string[]>();
    for (const entry of fileTypes)
      byFamily.set(entry.family, [...(byFamily.get(entry.family) ?? []), entry.extension]);
    for (const family of FILE_TYPE_FAMILIES)
      expect(byFamily.get(family.panel)).toEqual([...family.extensions]);
    expect(Object.fromEntries([...byFamily].map(([k, v]) => [k, v.length]))).toEqual({
      document: 13,
      illustrator: 7,
      music: 25,
      video: 16,
      image: 10,
    });
    expect(fileTypes.length).toBe(71);
    // webm is advertised for both music and video: family+extension is
    // the entry identity, never the extension alone.
    expect(new Set(fileTypes.map((e) => `${e.family}:${e.extension}`)).size).toBe(71);
    for (const entry of fileTypes)
      expect(entry.opensIn).toBe(
        entry.family === 'document'
          ? 'document'
          : entry.family === 'illustrator'
            ? 'illustrator'
            : 'editor',
      );
  });

  test('every inventory entry on disk is an enumerable table row with id and state', () => {
    const expected: Record<(typeof INVENTORY_FILES)[number], number> = {
      'commands-inventory.md': collectCommands().length,
      'settings-inventory.md': collectSettings().length,
      'trpc-inventory.md': collectProcedures().length,
      'file-types-inventory.md': collectFileTypes().length,
    };
    for (const name of INVENTORY_FILES) {
      const parsed = parseRequirementsFile(
        `.agents/requirements/${name}`,
        readFileSync(path.join(root, '.agents/requirements', name), 'utf8'),
      );
      const entries = parsed.rows.filter((row) => row.kind === 'table-row');
      expect(entries.length).toBe(expected[name]);
      expect(entries.every((row) => row.id !== null && row.state === 'none')).toBe(true);
      expect(new Set(entries.map((row) => row.id)).size).toBe(entries.length);
    }
  }, 120_000);

  test('regeneration preserves entry req ids by entry key across label edits', () => {
    const existing = [
      '# X <!-- req:x-0001 -->',
      '',
      'Generated by y <!-- req:x-0002 -->',
      '',
      '<!-- req:x-0003 -->',
      '',
      '| Command | Label |',
      '| --- | --- |',
      '| `alpha` | Old label | <!-- req:x-0004 -->',
      '| `beta` | Beta | <!-- req:x-0005 -->',
      '',
    ].join('\n');
    const rendered = [
      '# X',
      '',
      'Generated by y',
      '',
      '| Command | Label |',
      '| --- | --- |',
      '| `beta` | Beta |',
      '| `alpha` | New label |',
      '| `gamma` | Gamma |',
      '',
    ].join('\n');
    const out = withCarriers(rendered, existing);
    expect(out).toContain('| `alpha` | New label | <!-- req:x-0004 -->');
    expect(out).toContain('| `beta` | Beta | <!-- req:x-0005 -->');
    expect(out).toContain('| `gamma` | Gamma |\n');
  });

  test('regeneration preserves req id carriers', () => {
    const existing =
      '# X <!-- req:x-0001 -->\n\nGenerated by y <!-- req:x-0002 -->\n\n<!-- req:x-0003 -->\n\n| A |\n';
    const rendered = '# X\n\nGenerated by y\n\n| A |\n';
    expect(withCarriers(rendered, existing)).toBe(existing);
  });
});

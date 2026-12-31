import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  duplicateEntryGroups,
  enumerateAllRegistries,
  fileExtensionDivergence,
  type RegistryEnumeration,
  repoRoot,
  uniqueEntryKey,
} from '../../explorer/registries';
import {
  scanCommandExports,
  scanExtensionExports,
  scanNonExportedExtensionSets,
} from '../../explorer/registries-static';

/**
 * Registry enumeration (issue #1735, unit 2/4). Counts are the real
 * counts on origin/dev at enumeration time; when a registry grows,
 * update the count here in the same change — that is the point:
 * the explorer's action space changing must be a reviewed event,
 * never a silent drift.
 */

const root = repoRoot();
let cached: RegistryEnumeration | null = null;
function all(): RegistryEnumeration {
  cached ??= enumerateAllRegistries(root);
  return cached;
}

describe('explorer registry enumeration', () => {
  test('unified entries cover every registry with real counts', () => {
    const { entries, countsByKind } = all();
    expect(countsByKind).toEqual({
      panel: 24,
      'setting-section': 17,
      setting: 479,
      keybinding: 278,
      'context-menu-target': 43,
      'context-menu-action': 140,
      command: 577,
      'file-extension': 278,
      'trpc-procedure': 3297,
    });
    expect(entries.length).toBe(5133);
    // Every entry is traceable and uniquely keyable for the
    // unit 1/4 accounting (which throws on duplicate ids).
    for (const entry of entries) {
      expect(entry.id.length).toBeGreaterThan(0);
      expect(entry.source.length).toBeGreaterThan(0);
    }
    expect(new Set(entries.map(uniqueEntryKey)).size).toBe(entries.length);
  }, 60_000);

  test('panels and settings come from the runtime registries', () => {
    const panels = all().entries.filter((e) => e.kind === 'panel');
    expect(panels.map((e) => e.id)).toContain('files');
    expect(panels.map((e) => e.id)).toContain('settings');
    expect(panels[0]?.source).toBe('packages/lib/src/panel-ids.ts#PANEL_IDS');
    const settings = all().entries.filter((e) => e.kind === 'setting');
    expect(new Set(settings.map((e) => e.id)).size).toBe(479);
    expect(settings.map((e) => e.id)).toContain('general.language');
    const sections = all().entries.filter((e) => e.kind === 'setting-section');
    expect(sections.map((e) => e.id)).toContain('appearance');
  });

  test('keybinding and context-menu profiles enumerate per pack, empty packs named', () => {
    const { entries, profiles } = all();
    const keybindings = entries.filter((e) => e.kind === 'keybinding');
    const byPack = (pack: string) =>
      keybindings.filter((e) => e.source.includes(`/${pack}/`)).length;
    expect(byPack('vscode')).toBe(223);
    expect(byPack('zed')).toBe(55);
    // 109 vscode + 1 zed when-clauses ride on the entries verbatim.
    expect(keybindings.filter((e) => e.when !== undefined).length).toBe(110);
    expect(
      keybindings.find(
        (e) => e.id === 'editor.action.formatDocument' && e.source.includes('/vscode/'),
      )?.when,
    ).toBeUndefined();
    expect(keybindings.find((e) => e.id === 'undo' && e.source.includes('/vscode/'))?.when).toBe(
      'editorTextFocus',
    );
    expect(profiles.emptyKeybindingPacks).toEqual([
      'chatgpt',
      'claude',
      'dockflow',
      'macos',
      'windows',
      'windows-xp',
    ]);
    expect(profiles.emptyContextMenuPacks).toEqual(['chatgpt', 'claude', 'dockflow', 'windows-xp']);
    const actions = entries.filter((e) => e.kind === 'context-menu-action');
    expect(actions.filter((e) => e.source.includes('/macos/')).length).toBe(36);
    expect(actions.filter((e) => e.source.includes('/vscode/')).length).toBe(33);
    expect(actions.filter((e) => e.source.includes('/windows/')).length).toBe(35);
    expect(actions.filter((e) => e.source.includes('/zed/')).length).toBe(36);
    // Context-menu action `when` is the profile target.
    expect(actions.every((e) => e.when !== undefined)).toBe(true);
  });

  test('command arrays enumerate as found; duplicate ids are reported, not merged', () => {
    const commands = all().entries.filter((e) => e.kind === 'command');
    const bySource = (suffix: string) => commands.filter((e) => e.source.endsWith(suffix)).length;
    expect(bySource('#CAD_COMMANDS')).toBe(22);
    expect(bySource('#DEBUG_COMMANDS')).toBe(17);
    expect(bySource('#EDITOR_ACTION_COMMANDS')).toBe(163);
    expect(bySource('#PCB_COMMANDS')).toBe(63);
    expect(bySource('#MUSIC_COMMANDS')).toBe(14);
    expect(bySource('#QUICK_ACCESS_COMMANDS')).toBe(14);
    expect(bySource('#DEFAULT_QUICK_ACCESS_COMMANDS')).toBe(4);
    expect(bySource('#CLI_COMMANDS')).toBe(16);
    expect(bySource('#MATH_COMMANDS')).toBe(50);
    expect(bySource('#KEYBOARD_COMMANDS')).toBe(70);
    expect(bySource('#KNOWN_COMMANDS')).toBe(123);
    expect(
      commands.filter(
        (e) => e.source === 'packages/client/src/lib/video-and-more.ts#REMOTE_COMMANDS',
      ).length,
    ).toBe(9);
    expect(
      commands.filter(
        (e) => e.source === 'packages/client/src/lib/video-extensions.ts#REMOTE_COMMANDS',
      ).length,
    ).toBe(12);
    // Debug commands carry their when-clauses verbatim.
    expect(commands.find((e) => e.id === 'workbench.action.debug.start')?.when).toBe(
      "debugState == 'inactive'",
    );
    // The known duplicate-id gaps (formulation track A owns the fix):
    // two REMOTE_COMMANDS arrays, quick-access defaults repeating
    // quick-access/editor commands, and the LaTeX vocabulary
    // (KNOWN_COMMANDS) overlapping the MATH_COMMANDS gallery keys.
    const duplicates = duplicateEntryGroups(commands);
    expect(duplicates).toHaveLength(55);
    const appDuplicates = duplicates.filter(
      (d) => !d.sources.some((s) => s.endsWith('#KNOWN_COMMANDS')),
    );
    expect(appDuplicates.map((d) => `${d.id}:${d.sources.length}`)).toEqual([
      'mute:2',
      'next:2',
      'pause:2',
      'play:2',
      'previous:2',
      'print:2',
      'redo:3',
      'save:2',
      'undo:3',
      'volume:2',
    ]);
    const latexDuplicates = duplicates.filter((d) =>
      d.sources.some((s) => s.endsWith('#KNOWN_COMMANDS')),
    );
    expect(latexDuplicates).toHaveLength(45);
    expect(latexDuplicates.every((d) => d.sources.some((s) => s.endsWith('#MATH_COMMANDS')))).toBe(
      true,
    );
  });

  test('static scan fails on an unregistered *_COMMANDS / *EXTENSIONS export', () => {
    const commands = scanCommandExports(root);
    expect(commands.found.length).toBe(21);
    expect(commands.unregistered).toEqual([]);
    expect(commands.stale).toEqual([]);
    expect(commands.unscannable).toEqual([]);
    const extensions = scanExtensionExports(root);
    expect(extensions.found.length).toBe(41);
    expect(extensions.unregistered).toEqual([]);
    expect(extensions.stale).toEqual([]);
    expect(extensions.unscannable).toEqual([]);

    // Planted: a new command array nobody registered is named.
    const planted = mkdtempSync(path.join(tmpdir(), 'explorer-registries-'));
    try {
      for (const dir of ['packages', 'plugins', 'apps']) {
        mkdirSync(path.join(planted, dir), { recursive: true });
      }
      writeFileSync(
        path.join(planted, 'packages/planted.ts'),
        'export const PLANTED_COMMANDS = [{ id: "planted.run" }];\n' +
          'export const PLANTED_EXTENSIONS = [".xyz"];\n',
      );
      expect(scanCommandExports(planted).unregistered).toEqual([
        { exportName: 'PLANTED_COMMANDS', source: 'packages/planted.ts' },
      ]);
      expect(scanExtensionExports(planted).unregistered).toEqual([
        { exportName: 'PLANTED_EXTENSIONS', source: 'packages/planted.ts' },
      ]);
    } finally {
      rmSync(planted, { recursive: true, force: true });
    }
  }, 60_000);
});

describe('explorer registry gaps', () => {
  test('file-type extension sets report divergence per domain', () => {
    const divergence = fileExtensionDivergence();
    const byDomain = new Map(divergence.map((d) => [d.domain, d]));
    // Client and server document sets agree exactly.
    expect(byDomain.get('document')?.divergent).toEqual([]);
    expect(byDomain.get('document')?.sets.map((s) => s.count)).toEqual([13, 13]);
    // Five audio sets (catalogue, native, shell, server, tag
    // writeback) disagree on 20 extensions, and on dot style.
    const audio = byDomain.get('audio');
    expect(audio?.sets.map((s) => `${s.count}/${s.dotStyle}`)).toEqual([
      '25/bare',
      '11/bare',
      '11/dot',
      '25/dot',
      '24/bare',
    ]);
    expect(audio?.divergent.map((d) => d.extension)).toEqual([
      'aif',
      'aiff',
      'alac',
      'ape',
      'dff',
      'dsf',
      'm4b',
      'mka',
      'mp+',
      'mp4',
      'mpc',
      'mpp',
      'oga',
      'shn',
      'tak',
      'tta',
      'wave',
      'webm',
      'wma',
      'wv',
    ]);
    // Binary document sets disagree only on pdf; image sets only
    // on svg (github-code adds it to the registry set).
    expect(byDomain.get('document-binary')?.divergent.map((d) => d.extension)).toEqual(['pdf']);
    expect(byDomain.get('image')?.divergent.map((d) => d.extension)).toEqual(['svg']);
    // Two video sets: library (16) is a strict subset of open (26).
    const video = byDomain.get('video');
    expect(video?.sets.map((s) => s.count)).toEqual([16, 26]);
    expect(video?.divergent.map((d) => d.extension)).toEqual([
      '3g2',
      'apng',
      'dv',
      'f4v',
      'gif',
      'm3u8',
      'mts',
      'mxf',
      'ogg',
      'webp',
    ]);
  });

  test('non-exported extension sets are named as unenumerable gaps', () => {
    const sets = scanNonExportedExtensionSets(root);
    expect(sets.length).toBe(7);
    const byName = (name: string) => sets.filter((s) => s.name === name);
    // One unexported audio set remains, computed (values unreadable).
    expect(byName('AUDIO_EXT').map((s) => s.form)).toEqual(['array']);
    expect(byName('AUDIO_EXT')[0]?.values).toBeNull();
    expect(sets.find((s) => s.name === 'BINARY_EXTENSIONS')?.values?.length).toBe(43);
    expect(sets.find((s) => s.name === 'COMPOUND_EXTENSIONS')?.values?.length).toBe(9);
    // Computed/record forms cannot be read as literal value lists.
    expect(sets.find((s) => s.name === 'WRITEABLE_EXTENSIONS')?.values).toBeNull();
    expect(sets.find((s) => s.name === 'INPUT_EXT')?.form).toBe('record');
    expect(sets.find((s) => s.name === 'INPUT_EXT')?.values).toBeNull();
  }, 60_000);

  test('tRPC procedures enumerate statically with no unresolved expressions', () => {
    const { trpc } = all();
    expect(trpc.procedures.length).toBe(3297);
    expect(trpc.unresolved).toEqual([]);
    const ids = new Set(trpc.procedures.map((p) => p.id));
    expect(ids.size).toBe(3297);
    for (const id of [
      'health',
      'me',
      'authProviders',
      'layouts.get',
      'layouts.save',
      'integrations.googleDriveFiles',
      'cad.export.model',
      'music.offlineCollections',
      'video.cachePolicy',
      'sheet.applyNamedCellStyle',
    ]) {
      expect(ids.has(id)).toBe(true);
    }
    // Legacy alias: agent router served under both prefixes.
    expect(trpc.procedures.filter((p) => p.id.startsWith('agent.')).length).toBe(18);
    expect(trpc.procedures.filter((p) => p.id.startsWith('chat.')).length).toBe(18);
    // The one real duplicate: sortPlaylist defined in two music
    // procedure records; the later spread (playlist-depth) wins.
    expect(trpc.duplicates).toEqual([
      'music.sortPlaylist (packages/server/src/music-playlist-io.ts and ' +
        'packages/server/src/music-playlist-depth.ts)',
    ]);
    expect(trpc.procedures.find((p) => p.id === 'music.sortPlaylist')?.source).toBe(
      'packages/server/src/music-playlist-depth.ts',
    );
    // Every procedure traces to a server source file.
    expect(trpc.procedures.every((p) => p.source.startsWith('packages/server/src/'))).toBe(true);
  });
});

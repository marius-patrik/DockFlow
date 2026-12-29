import { describe, expect, test } from 'bun:test';
import {
  composePluginIndex,
  type DiscoveredPlugin,
  type PluginEnableState,
} from '@dockflow/lib/plugin';

// Generated-index composition (Cordis plan D4, issue #570): the
// folder scan plus persisted enable/order state compose into the
// index through one pure function. Failure is per-entry with a
// named diagnostic; siblings always compose.

const empty: PluginEnableState = {
  install: { enabled: {}, order: [] },
  account: { enabled: {}, order: [] },
};

function found(id: string, overrides: Partial<DiscoveredPlugin> = {}): DiscoveredPlugin {
  return {
    folderId: id,
    source: 'in-tree',
    path: `plugins/${id}`,
    manifest: {
      id,
      title: id,
      version: '0.1.0',
      clientEntry: 'client.ts',
      serverEntry: 'server.ts',
    },
    ...overrides,
  };
}

describe('composePluginIndex', () => {
  test('zero discovered plugins composes to an empty index', () => {
    expect(composePluginIndex([], empty)).toEqual({ entries: [], diagnostics: [] });
  });

  test('entries carry manifest facts and resolved scope state in load order', () => {
    const state: PluginEnableState = {
      install: { enabled: { git: false }, order: ['music'] },
      account: { enabled: {}, order: ['git'] },
    };
    const index = composePluginIndex([found('pdf'), found('git'), found('music')], state);
    expect(index.diagnostics).toEqual([]);
    expect(
      index.entries.map(({ id, enabled, enabledSource, loadIndex }) => ({
        id,
        enabled,
        enabledSource,
        loadIndex,
      })),
    ).toEqual([
      { id: 'git', enabled: false, enabledSource: 'install', loadIndex: 0 },
      { id: 'music', enabled: true, enabledSource: 'default', loadIndex: 1 },
      { id: 'pdf', enabled: true, enabledSource: 'default', loadIndex: 2 },
    ]);
    expect(index.entries[0]?.manifest.version).toBe('0.1.0');
    expect(index.entries[0]?.path).toBe('plugins/git');
  });

  test('persisted ids with no folder produce no entry and survive in state', () => {
    const state: PluginEnableState = {
      install: { enabled: { gone: false }, order: ['gone', 'pdf'] },
      account: { enabled: {}, order: [] },
    };
    const without = composePluginIndex([found('pdf')], state);
    expect(without.entries.map((entry) => entry.id)).toEqual(['pdf']);
    const restored = composePluginIndex([found('pdf'), found('gone')], state);
    expect(
      restored.entries.map(({ id, enabled, loadIndex }) => ({ id, enabled, loadIndex })),
    ).toEqual([
      { id: 'gone', enabled: false, loadIndex: 0 },
      { id: 'pdf', enabled: true, loadIndex: 1 },
    ]);
  });

  test('duplicate id excludes every claimant and names both paths', () => {
    const index = composePluginIndex(
      [
        found('git'),
        found('pdf'),
        found('git', { source: 'data', path: '.data/plugins/git' }),
      ],
      empty,
    );
    expect(index.entries.map((entry) => entry.id)).toEqual(['pdf']);
    expect(index.diagnostics).toEqual([
      {
        pluginId: 'git',
        paths: ['plugins/git', '.data/plugins/git'],
        reason: 'duplicate plugin id claimed by plugins/git and .data/plugins/git',
      },
    ]);
  });

  test('invalid id, id mismatch, unreadable manifest and missing entry are named diagnostics', () => {
    const index = composePluginIndex(
      [
        found('ok'),
        found('bad id!'),
        found('renamed', {
          manifest: {
            id: 'other',
            title: 'Renamed',
            version: '0.1.0',
            clientEntry: null,
            serverEntry: 'server.ts',
          },
        }),
        found('broken', { manifest: null, manifestError: 'manifest.json is not valid JSON' }),
        found('hollow', { missingEntries: ['client.ts'] }),
      ],
      empty,
    );
    expect(index.entries.map((entry) => entry.id)).toEqual(['ok']);
    expect(index.diagnostics).toEqual([
      { pluginId: 'bad id!', paths: ['plugins/bad id!'], reason: 'invalid plugin id: bad id!' },
      {
        pluginId: 'renamed',
        paths: ['plugins/renamed'],
        reason: 'manifest id other does not equal folder name renamed',
      },
      {
        pluginId: 'broken',
        paths: ['plugins/broken'],
        reason: 'manifest.json is not valid JSON',
      },
      {
        pluginId: 'hollow',
        paths: ['plugins/hollow'],
        reason: 'missing declared entry file: client.ts',
      },
    ]);
  });

  test('composition is deterministic for the same scan and state', () => {
    const scan = [found('pdf'), found('git', { source: 'data', path: '.data/plugins/git' })];
    expect(composePluginIndex(scan, empty)).toEqual(composePluginIndex(scan, empty));
  });
});

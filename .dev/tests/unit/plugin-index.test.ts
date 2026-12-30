import { describe, expect, test } from 'bun:test';
import {
  composePluginIndex,
  type DiscoveredPlugin,
  type PluginEnableState,
  parsePluginManifest,
  renderPluginIndex,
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
      [found('git'), found('pdf'), found('git', { source: 'data', path: '.data/plugins/git' })],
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

describe('parsePluginManifest', () => {
  test('drop-in entry becomes the server entry, client explicitly none', () => {
    expect(
      parsePluginManifest(
        {
          id: 'example-hello',
          title: 'Example Hello',
          version: '0.1.0',
          entry: 'index.ts',
          inject: [],
          permissions: [],
        },
        'data',
      ),
    ).toEqual({
      manifest: {
        id: 'example-hello',
        title: 'Example Hello',
        version: '0.1.0',
        clientEntry: null,
        serverEntry: 'index.ts',
      },
      error: null,
    });
  });

  test('in-tree manifest keeps both entries, inject, provides, permissions', () => {
    expect(
      parsePluginManifest(
        {
          id: 'git',
          title: 'Git',
          version: '1.2.3',
          clientEntry: 'components/index.ts',
          serverEntry: 'functions/index.ts',
          provides: ['git'],
          permissions: ['fs:workspace', 'shell'],
        },
        'in-tree',
      ).manifest,
    ).toEqual({
      id: 'git',
      title: 'Git',
      version: '1.2.3',
      clientEntry: 'components/index.ts',
      serverEntry: 'functions/index.ts',
      provides: ['git'],
      permissions: ['fs:workspace', 'shell'],
    });
  });

  test('escaping entry, unknown field and unknown permission are named errors', () => {
    expect(
      parsePluginManifest({ id: 'x', title: 'X', version: '0.1.0', entry: '../outside.ts' }, 'data')
        .error,
    ).toBe('manifest entry must stay inside the plugin folder: ../outside.ts');
    expect(
      parsePluginManifest(
        { id: 'x', title: 'X', version: '0.1.0', entry: 'index.ts', surprise: true },
        'data',
      ).error,
    ).toBe('manifest has unknown field: surprise');
    expect(
      parsePluginManifest(
        { id: 'x', title: 'X', version: '0.1.0', entry: 'index.ts', permissions: ['root'] },
        'data',
      ).error,
    ).toBe('manifest declares unknown permission: root');
  });
});

describe('renderPluginIndex', () => {
  const scan = [
    found('pdf', {
      manifest: {
        id: 'pdf',
        title: 'PDF',
        version: '0.2.0',
        clientEntry: 'components/index.ts',
        serverEntry: null,
        inject: ['document'],
      },
    }),
    found('git', {
      manifest: {
        id: 'git',
        title: 'Git',
        version: '0.1.0',
        clientEntry: 'components/index.ts',
        serverEntry: 'functions/index.ts',
        provides: ['git'],
      },
    }),
    found('drop-in', { source: 'data', path: '.data/plugins/drop-in' }),
  ];

  test('client and server modules carry only their own entry thunks, sorted by id', () => {
    const rendered = renderPluginIndex(scan);
    expect(rendered.diagnostics).toEqual([]);
    expect(rendered.client).toContain('generatedClientPlugins');
    expect(rendered.client).toContain(
      'load: () => import("../../../../plugins/git/components/index.ts")',
    );
    expect(rendered.client).toContain(
      'load: () => import("../../../../plugins/pdf/components/index.ts")',
    );
    expect(rendered.client.indexOf('"git"')).toBeLessThan(rendered.client.indexOf('"pdf"'));
    expect(rendered.server).toContain('generatedServerPlugins');
    expect(rendered.server).toContain(
      'load: () => import("../../../plugins/git/functions/index.ts")',
    );
    const importsOf = (module: string) =>
      [...module.matchAll(/import\("([^"]+)"\)/g)].map((match) => match[1]);
    expect(importsOf(rendered.client)).toEqual([
      '../../../../plugins/git/components/index.ts',
      '../../../../plugins/pdf/components/index.ts',
    ]);
    expect(importsOf(rendered.server)).toEqual(['../../../plugins/git/functions/index.ts']);
  });

  test('services declaration merges provided services', () => {
    const rendered = renderPluginIndex(scan);
    expect(rendered.services).toContain('interface DockflowPluginServices');
    expect(rendered.services).toContain('"git": unknown;');
  });

  test('rendering is byte-identical for the same scan and hash-headed', () => {
    const first = renderPluginIndex(scan);
    const second = renderPluginIndex([...scan].reverse());
    expect(second.client).toBe(first.client);
    expect(second.server).toBe(first.server);
    expect(second.services).toBe(first.services);
    expect(first.client).toContain('GENERATED by .dev/scripts/generate-plugin-index.ts');
    expect(first.client).toMatch(/Input hash: [0-9a-f]{8}/);
  });

  test('zero plugins render empty modules and an empty service map', () => {
    const rendered = renderPluginIndex([]);
    expect(rendered.client).toContain(
      'generatedClientPlugins: readonly GeneratedPluginEntry[] = [',
    );
    expect(rendered.server).toContain('generatedServerPlugins');
    expect(rendered.services).toContain('interface DockflowPluginServices');
    expect(rendered.diagnostics).toEqual([]);
  });

  test('invalid folders are diagnostics and siblings still render', () => {
    const rendered = renderPluginIndex([
      found('git'),
      found('broken', { manifest: null, manifestError: 'manifest.json is missing' }),
    ]);
    expect(rendered.diagnostics).toEqual([
      { pluginId: 'broken', paths: ['plugins/broken'], reason: 'manifest.json is missing' },
    ]);
    expect([...rendered.client.matchAll(/import\("([^"]+)"\)/g)].map((match) => match[1])).toEqual([
      '../../../../plugins/git/client.ts',
    ]);
  });
});

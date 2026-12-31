import { describe, expect, test } from 'bun:test';
import {
  applyPluginScopeChange,
  EMPTY_PLUGIN_SCOPE_STATE,
  isPluginId,
  type PluginEnableState,
  parsePluginScopeState,
  resolvePluginLoadOrder,
} from '@dockflow/lib/plugin';
import { availablePluginIds } from '../../../packages/server/src/available-plugin-ids';
import { registerPluginAvailability } from '../../../packages/server/src/register-plugin-availability';

// Plugin enable scope and load order (Cordis D3, issue #570): the
// folder dictates availability, install state is the default, the
// account scope overrides it, and both scopes reorder load order.

const empty: PluginEnableState = {
  install: { enabled: {}, order: [] },
  account: { enabled: {}, order: [] },
};

describe('plugin enable state resolution', () => {
  test('present folders are enabled in folder order by default', () => {
    expect(resolvePluginLoadOrder(['pdf', 'git', 'explorer'], empty)).toEqual([
      { id: 'pdf', enabled: true, enabledSource: 'default', loadIndex: 0 },
      { id: 'git', enabled: true, enabledSource: 'default', loadIndex: 1 },
      { id: 'explorer', enabled: true, enabledSource: 'default', loadIndex: 2 },
    ]);
  });

  test('install disable is the default; account override wins both ways', () => {
    const state: PluginEnableState = {
      install: { enabled: { git: false, pdf: true }, order: [] },
      account: { enabled: { git: true, pdf: false }, order: [] },
    };
    const resolved = resolvePluginLoadOrder(['pdf', 'git'], state);
    expect(resolved).toEqual([
      { id: 'pdf', enabled: false, enabledSource: 'account', loadIndex: 0 },
      { id: 'git', enabled: true, enabledSource: 'account', loadIndex: 1 },
    ]);
    const inheriting = resolvePluginLoadOrder(['pdf', 'git'], {
      install: state.install,
      account: { enabled: {}, order: [] },
    });
    expect(inheriting.map((p) => [p.enabled, p.enabledSource])).toEqual([
      [true, 'install'],
      [false, 'install'],
    ]);
  });

  test('account order places first, then install order, then folder order', () => {
    const state: PluginEnableState = {
      install: { enabled: {}, order: ['explorer', 'pdf'] },
      account: { enabled: {}, order: ['git'] },
    };
    const resolved = resolvePluginLoadOrder(['pdf', 'git', 'explorer', 'music'], state);
    expect(resolved.map((p) => p.id)).toEqual(['git', 'explorer', 'pdf', 'music']);
    expect(resolved.map((p) => p.loadIndex)).toEqual([0, 1, 2, 3]);
  });

  test('absent-folder ids never resolve and duplicates collapse', () => {
    const state: PluginEnableState = {
      install: { enabled: { removed: false }, order: ['removed', 'pdf', 'pdf'] },
      account: { enabled: {}, order: ['ghost'] },
    };
    expect(resolvePluginLoadOrder(['pdf', 'pdf'], state).map((p) => p.id)).toEqual(['pdf']);
    expect(resolvePluginLoadOrder([], state)).toEqual([]);
  });

  test('a plugin named like an Object member resolves by its own override', () => {
    const state: PluginEnableState = {
      install: { enabled: {}, order: [] },
      account: { enabled: {}, order: [] },
    };
    expect(resolvePluginLoadOrder(['constructor'], state)[0]).toEqual({
      id: 'constructor',
      enabled: true,
      enabledSource: 'default',
      loadIndex: 0,
    });
  });
});

describe('plugin scope changes', () => {
  test('set-enabled stores, clears back to inherit, and never mutates input', () => {
    const off = applyPluginScopeChange(EMPTY_PLUGIN_SCOPE_STATE, {
      type: 'set-enabled',
      pluginId: 'git',
      enabled: false,
    });
    expect(off).toEqual({ enabled: { git: false }, order: [] });
    const cleared = applyPluginScopeChange(off, {
      type: 'set-enabled',
      pluginId: 'git',
      enabled: null,
    });
    expect(cleared).toEqual({ enabled: {}, order: [] });
    expect(off.enabled).toEqual({ git: false });
  });

  test('set-order replaces placement and deduplicates', () => {
    const placed = applyPluginScopeChange(
      { enabled: { git: false }, order: ['pdf'] },
      { type: 'set-order', order: ['music', 'git', 'music'] },
    );
    expect(placed).toEqual({ enabled: { git: false }, order: ['music', 'git'] });
  });

  test('move repositions one placed plugin and leaves the rest placed', () => {
    const state = { enabled: { git: false }, order: ['pdf', 'git', 'removed', 'music'] };
    expect(applyPluginScopeChange(state, { type: 'move', pluginId: 'music', toIndex: 1 })).toEqual({
      enabled: { git: false },
      order: ['pdf', 'music', 'git', 'removed'],
    });
    // Input is never mutated, absent-folder placements survive.
    expect(state.order).toEqual(['pdf', 'git', 'removed', 'music']);
  });

  test('move inserts an unplaced plugin and clamps the index', () => {
    const state = { enabled: {}, order: ['pdf', 'git'] };
    expect(applyPluginScopeChange(state, { type: 'move', pluginId: 'music', toIndex: 99 })).toEqual(
      { enabled: {}, order: ['pdf', 'git', 'music'] },
    );
    expect(applyPluginScopeChange(state, { type: 'move', pluginId: 'music', toIndex: -3 })).toEqual(
      { enabled: {}, order: ['music', 'pdf', 'git'] },
    );
    expect(applyPluginScopeChange(state, { type: 'move', pluginId: 'pdf', toIndex: 1 })).toEqual({
      enabled: {},
      order: ['git', 'pdf'],
    });
  });

  test('move rejects malformed ids and non-integer indexes', () => {
    expect(() =>
      applyPluginScopeChange(EMPTY_PLUGIN_SCOPE_STATE, {
        type: 'move',
        pluginId: '../escape',
        toIndex: 0,
      }),
    ).toThrow('invalid plugin id');
    expect(() =>
      applyPluginScopeChange(EMPTY_PLUGIN_SCOPE_STATE, {
        type: 'move',
        pluginId: 'git',
        toIndex: 1.5,
      }),
    ).toThrow('toIndex must be an integer');
  });

  test('reset returns the empty state; malformed ids throw', () => {
    expect(
      applyPluginScopeChange({ enabled: { git: false }, order: ['git'] }, { type: 'reset' }),
    ).toEqual({ enabled: {}, order: [] });
    expect(() =>
      applyPluginScopeChange(EMPTY_PLUGIN_SCOPE_STATE, {
        type: 'set-enabled',
        pluginId: '../escape',
        enabled: true,
      }),
    ).toThrow('invalid plugin id');
    expect(() =>
      applyPluginScopeChange(EMPTY_PLUGIN_SCOPE_STATE, { type: 'set-order', order: [''] }),
    ).toThrow('invalid plugin id');
  });
});

describe('persisted scope state parsing', () => {
  test('well-formed entries survive, including absent-folder ids', () => {
    expect(
      parsePluginScopeState({
        enabled: { git: false, removed: true },
        order: ['removed', 'git'],
      }),
    ).toEqual({ enabled: { git: false, removed: true }, order: ['removed', 'git'] });
  });

  test('malformed entries drop; non-objects read as empty', () => {
    expect(
      parsePluginScopeState({
        enabled: { git: 'yes', '../x': true, pdf: false },
        order: ['pdf', 'pdf', 42, ''],
      }),
    ).toEqual({ enabled: { pdf: false }, order: ['pdf'] });
    expect(parsePluginScopeState(null)).toEqual({ enabled: {}, order: [] });
    expect(parsePluginScopeState('git')).toEqual({ enabled: {}, order: [] });
    expect(parsePluginScopeState([])).toEqual({ enabled: {}, order: [] });
  });

  test('plugin ids are folder names', () => {
    expect(isPluginId('pdf')).toBe(true);
    expect(isPluginId('my-plugin_2.0')).toBe(true);
    expect(isPluginId('.hidden')).toBe(false);
    expect(isPluginId('a/b')).toBe(false);
    expect(isPluginId('')).toBe(false);
    expect(isPluginId('x'.repeat(129))).toBe(false);
  });
});

describe('plugin availability seam', () => {
  test('no loader registered means nothing is available; registration dictates the list', () => {
    expect(availablePluginIds()).toEqual([]);
    const unregister = registerPluginAvailability(() => ['git', 'pdf', 'git']);
    try {
      expect(availablePluginIds()).toEqual(['git', 'pdf']);
    } finally {
      unregister();
    }
    expect(availablePluginIds()).toEqual([]);
  });
});

describe('plugins API projection', () => {
  test('plugins procedures project to MCP tools', async () => {
    // The router mounts as `plugins` in trpc.ts; projecting it
    // directly proves the MCP surface without importing the whole
    // app router (lazy-auth.test.ts already pays that import).
    const { pluginsRouter } = await import('../../../packages/server/src/plugin-scope');
    const { buildToolRegistry } = await import(
      '../../../packages/server/src/mcp/build-tool-registry'
    );
    const paths = buildToolRegistry(pluginsRouter)
      .map((tool) => tool.path)
      .filter((path) => !path.startsWith('ui.'))
      .sort();
    expect(paths).toEqual(['move', 'reset', 'setEnabled', 'setOrder', 'state']);
  });
});

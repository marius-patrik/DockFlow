import { describe, expect, test } from 'bun:test';
import {
  buildPluginRows,
  type PluginStateFact,
} from '../../../packages/client/src/lib/plugins/build-plugin-rows';
import { reorderPluginOrder } from '../../../packages/client/src/lib/plugins/reorder-plugin-order';

// Plugins UI view-model (Cordis plan D3, issue #570): rows merge
// catalog + scope choice + resolved order + diagnostics; absent
// folders keep remembered choices as dormant rows; one reorder
// step persists the full effective order without forgetting
// absent placements.

function catalog(id: string) {
  return {
    id,
    title: `Title ${id}`,
    version: '1.0.0',
    source: 'data' as const,
    path: `.data/plugins/${id}`,
    hasClientEntry: false,
    hasServerEntry: true,
    serverRunning: true,
    inject: [],
    provides: [],
    permissions: [],
  };
}

const state: PluginStateFact = {
  available: ['alpha', 'beta'],
  plugins: [catalog('alpha'), catalog('beta')],
  diagnostics: [
    { pluginId: 'beta', paths: ['.data/plugins/beta'], reason: 'entry failed' },
    { pluginId: 'gone-broken', paths: ['.data/plugins/gone-broken'], reason: 'bad manifest' },
  ],
  install: { enabled: { beta: false, ghost: true }, order: ['beta', 'ghost', 'alpha'] },
  account: { enabled: { beta: true }, order: [] },
  resolved: [
    { id: 'beta', enabled: true, enabledSource: 'account', loadIndex: 0 },
    { id: 'alpha', enabled: true, enabledSource: 'default', loadIndex: 1 },
  ],
  installResolved: [
    { id: 'beta', enabled: false, enabledSource: 'install', loadIndex: 0 },
    { id: 'alpha', enabled: true, enabledSource: 'default', loadIndex: 1 },
  ],
  canEditInstall: true,
};

describe('buildPluginRows', () => {
  test('account rows carry account choice, effective state and diagnostics', () => {
    const { rows, dormant, orphanDiagnostics } = buildPluginRows(state, 'account');
    expect(rows.map((row) => row.catalog.id)).toEqual(['beta', 'alpha']);
    expect(rows[0]).toMatchObject({ choice: true, enabled: true, enabledSource: 'account' });
    expect(rows[0]?.diagnostics.map((d) => d.reason)).toEqual(['entry failed']);
    expect(rows[1]).toMatchObject({ choice: null, enabled: true, enabledSource: 'default' });
    expect(dormant).toEqual([]);
    expect(orphanDiagnostics.map((d) => d.pluginId)).toEqual(['gone-broken']);
  });

  test('install rows resolve against install scope and surface dormant choices', () => {
    const { rows, dormant } = buildPluginRows(state, 'install');
    expect(rows[0]).toMatchObject({ choice: false, enabled: false, enabledSource: 'install' });
    expect(dormant).toEqual([{ id: 'ghost', choice: true, placed: true }]);
  });
});

describe('reorderPluginOrder', () => {
  test('moves one step and keeps absent placements after available ids', () => {
    expect(reorderPluginOrder(['beta', 'alpha'], ['beta', 'ghost', 'alpha'], 'alpha', -1)).toEqual([
      'alpha',
      'beta',
      'ghost',
    ]);
    expect(reorderPluginOrder(['beta', 'alpha'], [], 'beta', 1)).toEqual(['alpha', 'beta']);
  });

  test('edge and unknown moves return null', () => {
    expect(reorderPluginOrder(['beta', 'alpha'], [], 'beta', -1)).toBeNull();
    expect(reorderPluginOrder(['beta', 'alpha'], [], 'alpha', 1)).toBeNull();
    expect(reorderPluginOrder(['beta'], [], 'nope', 1)).toBeNull();
  });
});
